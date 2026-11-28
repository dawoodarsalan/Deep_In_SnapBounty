// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract SnapBounty is EIP712, ReentrancyGuard {
    using ECDSA for bytes32;

    enum ChallengeStatus { Active, Completed, Refunded }

    struct Challenge {
        address creator;
        string title;
        string targetCategory;
        uint256 depositedAmount;
        uint256 createdAt;
        uint256 expiresAt;
        ChallengeStatus status;
        address winner;
        bytes32 rewardedImageHash;
    }

    bytes32 public constant APPROVAL_TYPEHASH = keccak256(
        "AIApproval(uint256 challengeId,address participant,bytes32 imageHash,bytes32 approvalId,uint256 expiresAt)"
    );

    address public immutable platformTreasury;
    address public verifier;
    uint256 public challengeCount;
    uint256 public participantRewardBalance;
    uint256 public platformFeeBalance;
    uint256 public withdrawnPlatformFees;

    mapping(uint256 => Challenge) private challenges;
    mapping(address => uint256) public withdrawableRewards;
    mapping(bytes32 => bool) public usedImageHashes;
    mapping(bytes32 => bool) public usedApprovals;

    event ChallengeCreated(uint256 indexed challengeId, address indexed creator, string title, string targetCategory, uint256 depositedAmount, uint256 expiresAt);
    event RewardClaimed(uint256 indexed challengeId, address indexed participant, bytes32 indexed imageHash, uint256 participantReward, uint256 platformFee);
    event ChallengeRefunded(uint256 indexed challengeId, address indexed creator, uint256 amount);
    event RewardWithdrawn(address indexed participant, uint256 amount);
    event PlatformFeesWithdrawn(address indexed treasury, uint256 amount);
    event VerifierUpdated(address indexed previousVerifier, address indexed newVerifier);

    constructor(address initialVerifier, address treasury)
        EIP712("SnapBounty", "1")
    {
        require(initialVerifier != address(0), "invalid verifier");
        require(treasury != address(0), "invalid treasury");
        verifier = initialVerifier;
        platformTreasury = treasury;
    }

    function createChallenge(
        string calldata title,
        string calldata targetCategory,
        uint256 expiresAt
    ) external payable returns (uint256 challengeId) {
        require(msg.value > 0, "reward required");
        require(bytes(title).length > 0, "title required");
        require(bytes(targetCategory).length > 0, "category required");
        require(expiresAt > block.timestamp, "invalid deadline");

        challengeId = ++challengeCount;
        challenges[challengeId] = Challenge({
            creator: msg.sender,
            title: title,
            targetCategory: targetCategory,
            depositedAmount: msg.value,
            createdAt: block.timestamp,
            expiresAt: expiresAt,
            status: ChallengeStatus.Active,
            winner: address(0),
            rewardedImageHash: bytes32(0)
        });
        emit ChallengeCreated(challengeId, msg.sender, title, targetCategory, msg.value, expiresAt);
    }

    function getChallenge(uint256 challengeId) external view returns (Challenge memory) {
        require(challengeId > 0 && challengeId <= challengeCount, "challenge missing");
        return challenges[challengeId];
    }

    function claimReward(
        uint256 challengeId,
        bytes32 imageHash,
        bytes32 approvalId,
        uint256 approvalExpiresAt,
        bytes calldata signature
    ) external nonReentrant {
        Challenge storage challenge = challenges[challengeId];
        require(challenge.creator != address(0), "challenge missing");
        require(challenge.status == ChallengeStatus.Active, "challenge not active");
        require(block.timestamp < challenge.expiresAt, "challenge expired");
        require(msg.sender != challenge.creator, "creator cannot claim");
        require(approvalExpiresAt >= block.timestamp, "approval expired");
        require(!usedImageHashes[imageHash], "image already rewarded");
        require(!usedApprovals[approvalId], "approval replayed");

        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(
            APPROVAL_TYPEHASH,
            challengeId,
            msg.sender,
            imageHash,
            approvalId,
            approvalExpiresAt
        )));
        require(ECDSA.recover(digest, signature) == verifier, "invalid verifier signature");

        uint256 participantReward = (challenge.depositedAmount * 80) / 100;
        uint256 platformFee = challenge.depositedAmount - participantReward;

        challenge.status = ChallengeStatus.Completed;
        challenge.winner = msg.sender;
        challenge.rewardedImageHash = imageHash;
        usedImageHashes[imageHash] = true;
        usedApprovals[approvalId] = true;
        withdrawableRewards[msg.sender] += participantReward;
        participantRewardBalance += participantReward;
        platformFeeBalance += platformFee;

        emit RewardClaimed(challengeId, msg.sender, imageHash, participantReward, platformFee);
    }

    function withdrawRewards() external nonReentrant {
        uint256 amount = withdrawableRewards[msg.sender];
        require(amount > 0, "nothing to withdraw");
        withdrawableRewards[msg.sender] = 0;
        participantRewardBalance -= amount;
        (bool sent,) = payable(msg.sender).call{value: amount}("");
        require(sent, "withdrawal failed");
        emit RewardWithdrawn(msg.sender, amount);
    }

    function withdrawPlatformFees() external nonReentrant {
        require(msg.sender == platformTreasury, "treasury only");
        require(platformFeeBalance > 0, "nothing to withdraw");
        uint256 amount = platformFeeBalance;
        platformFeeBalance = 0;
        withdrawnPlatformFees += amount;
        (bool sent,) = payable(platformTreasury).call{value: amount}("");
        require(sent, "withdrawal failed");
        emit PlatformFeesWithdrawn(platformTreasury, amount);
    }

    function refundExpiredChallenge(uint256 challengeId) external nonReentrant {
        Challenge storage challenge = challenges[challengeId];
        require(challenge.creator != address(0), "challenge missing");
        require(challenge.status == ChallengeStatus.Active, "challenge not active");
        require(block.timestamp >= challenge.expiresAt, "challenge not expired");
        require(msg.sender == challenge.creator, "creator only");

        challenge.status = ChallengeStatus.Refunded;
        uint256 amount = challenge.depositedAmount;
        (bool sent,) = payable(challenge.creator).call{value: amount}("");
        require(sent, "refund failed");
        emit ChallengeRefunded(challengeId, challenge.creator, amount);
    }

    function getAvailableReward(uint256 challengeId) external view returns (uint256 participantReward, uint256 platformFee) {
        require(challengeId > 0 && challengeId <= challengeCount, "challenge missing");
        uint256 total = challenges[challengeId].depositedAmount;
        participantReward = (total * 80) / 100;
        platformFee = total - participantReward;
    }

    function getPlatformRevenue() external view returns (uint256 accruedFees, uint256 withdrawnFees) {
        return (platformFeeBalance, withdrawnPlatformFees);
    }

    function updateVerifier(address newVerifier) external {
        require(msg.sender == platformTreasury, "treasury only");
        require(newVerifier != address(0), "invalid verifier");
        address previous = verifier;
        verifier = newVerifier;
        emit VerifierUpdated(previous, newVerifier);
    }
}
