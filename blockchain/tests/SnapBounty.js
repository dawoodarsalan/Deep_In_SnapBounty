const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("SnapBounty", function () {
  async function fixture() {
    const [deployer, verifier, treasury, creator, participant] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("SnapBounty");
    const contract = await Factory.deploy(verifier.address, treasury.address);
    await contract.waitForDeployment();
    return { contract, verifier, treasury, creator, participant };
  }

  async function claim(contract, verifier, creator, participant, label) {
    const deadline = (await time.latest()) + 3600;
    await contract.connect(creator).createChallenge("Bottle Hunt", "bottle", deadline, { value: ethers.parseEther("0.1") });
    const imageHash = ethers.keccak256(ethers.toUtf8Bytes(label));
    const approvalId = ethers.keccak256(ethers.toUtf8Bytes(label + "-approval"));
    const expires = (await time.latest()) + 900;
    const network = await ethers.provider.getNetwork();
    const domain = { name: "SnapBounty", version: "1", chainId: network.chainId, verifyingContract: await contract.getAddress() };
    const types = { AIApproval: [
      { name: "challengeId", type: "uint256" },
      { name: "participant", type: "address" },
      { name: "imageHash", type: "bytes32" },
      { name: "approvalId", type: "bytes32" },
      { name: "expiresAt", type: "uint256" },
    ] };
    const value = { challengeId: 1, participant: participant.address, imageHash, approvalId, expiresAt: expires };
    const signature = await verifier.signTypedData(domain, types, value);
    return { imageHash, approvalId, expires, signature };
  }

  it("creates a funded challenge", async function () {
    const { contract, creator } = await fixture();
    const deadline = (await time.latest()) + 3600;
    await expect(contract.connect(creator).createChallenge("Bottle Hunt", "bottle", deadline, { value: ethers.parseEther("0.1") }))
      .to.emit(contract, "ChallengeCreated");
  });

  it("rejects zero reward", async function () {
    const { contract, creator } = await fixture();
    await expect(contract.connect(creator).createChallenge("Bottle Hunt", "bottle", (await time.latest()) + 3600))
      .to.be.revertedWith("reward required");
  });

  it("accepts a valid signature and distributes 80/20", async function () {
    const { contract, verifier, creator, participant } = await fixture();
    const approval = await claim(contract, verifier, creator, participant, "valid-bottle");
    await expect(contract.connect(participant).claimReward(1, approval.imageHash, approval.approvalId, approval.expires, approval.signature))
      .to.emit(contract, "RewardClaimed");
    expect(await contract.withdrawableRewards(participant.address)).to.equal(ethers.parseEther("0.08"));
  });

  it("rejects duplicate image and replay", async function () {
    const { contract, verifier, creator, participant } = await fixture();
    const approval = await claim(contract, verifier, creator, participant, "duplicate-bottle");
    await contract.connect(participant).claimReward(1, approval.imageHash, approval.approvalId, approval.expires, approval.signature);
    await expect(contract.connect(participant).claimReward(1, approval.imageHash, approval.approvalId, approval.expires, approval.signature))
      .to.be.revertedWith("challenge not active");
  });

  it("allows creator to refund after expiration", async function () {
    const { contract, creator } = await fixture();
    await contract.connect(creator).createChallenge("Bottle Hunt", "bottle", (await time.latest()) + 100, { value: ethers.parseEther("0.1") });
    await time.increase(101);
    await expect(contract.connect(creator).refundExpiredChallenge(1)).to.emit(contract, "ChallengeRefunded");
  });

  it("allows participant and treasury withdrawals", async function () {
    const { contract, verifier, treasury, creator, participant } = await fixture();
    const approval = await claim(contract, verifier, creator, participant, "withdraw-bottle");
    await contract.connect(participant).claimReward(1, approval.imageHash, approval.approvalId, approval.expires, approval.signature);
    await expect(contract.connect(participant).withdrawRewards()).to.emit(contract, "RewardWithdrawn");
    await expect(contract.connect(treasury).withdrawPlatformFees()).to.emit(contract, "PlatformFeesWithdrawn");
  });
});
