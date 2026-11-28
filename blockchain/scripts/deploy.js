const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  const verifier = process.env.VERIFIER_ADDRESS || deployer.address;
  const treasury = process.env.TREASURY_ADDRESS || deployer.address;
  const network = await ethers.provider.getNetwork();
  const Factory = await ethers.getContractFactory("SnapBounty");
  const contract = await Factory.deploy(verifier, treasury);
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  const receipt = await contract.deploymentTransaction()?.wait();
  console.log(JSON.stringify({
    network: network.name,
    chainId: network.chainId.toString(),
    contractAddress: address,
    verifier,
    treasury,
    transactionHash: receipt?.hash,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
