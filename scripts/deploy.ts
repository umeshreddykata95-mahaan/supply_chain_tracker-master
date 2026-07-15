import hre from "hardhat";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import "dotenv/config";

async function main() {
  const { ethers } = await hre.network.connect();
  const signers = await ethers.getSigners();
  const deployer = signers[0];

  const networkName = (hre.network as any).name || "localhost";
  const chainId = (await ethers.provider.getNetwork()).chainId;

  console.log("═══════════════════════════════════════════");
  console.log("  ChainTrack — Supply Chain Tracker Deploy");
  console.log("═══════════════════════════════════════════");
  console.log(`  Network :  ${networkName} (Chain ID: ${chainId})`);
  console.log(`  Deployer:  ${deployer.address}`);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`  Balance :  ${ethers.formatEther(balance)} MATIC/ETH`);
  console.log("───────────────────────────────────────────\n");

  console.log("📦 Deploying SupplyChain contract...");
  const SupplyChain = await ethers.getContractFactory("SupplyChain");
  const supplyChain = await SupplyChain.deploy({
  gasPrice: ethers.parseUnits("30", "gwei"),
  gasLimit: 347470,
});

  await supplyChain.waitForDeployment();

  const address = await supplyChain.getAddress();
  console.log(` SupplyChain deployed to: ${address}`);

  // Print explorer link for Polygon networks
  if (chainId === 80002n) {
    console.log(`🔗 Explorer: https://amoy.polygonscan.com/address/${address}`);
  } else if (chainId === 137n) {
    console.log(`🔗 Explorer: https://polygonscan.com/address/${address}`);
  }

  // ─── Role Assignment ───
  console.log("\n🔑 Assigning roles...");

  // Deployer is always the Manufacturer
  await (await supplyChain.assignRole(deployer.address, 1)).wait();
  console.log(`  ✅ ${deployer.address} → Manufacturer (also Admin)`);

  // Assign Distributor if address provided
  const distributorAddr = process.env.DISTRIBUTOR_ADDRESS;
  if (distributorAddr) {
    await (await supplyChain.assignRole(distributorAddr, 2)).wait();
    console.log(`  ✅ ${distributorAddr} → Distributor`);
  }

  // Assign Retailer if address provided
  const retailerAddr = process.env.RETAILER_ADDRESS;
  if (retailerAddr) {
    await (await supplyChain.assignRole(retailerAddr, 3)).wait();
    console.log(`  ✅ ${retailerAddr} → Retailer`);
  }

  // On localhost, assign test accounts automatically
  if (chainId === 31337n && signers.length >= 3) {
    const [, distributor, retailer] = signers;
    await (await supplyChain.assignRole(distributor.address, 2)).wait();
    console.log(`  ✅ ${distributor.address} → Distributor (test account)`);
    await (await supplyChain.assignRole(retailer.address, 3)).wait();
    console.log(`  ✅ ${retailer.address} → Retailer (test account)`);
  }

  if (!distributorAddr && !retailerAddr && chainId !== 31337n) {
    console.log("\n  ⚠️  No DISTRIBUTOR_ADDRESS or RETAILER_ADDRESS set in .env");
    console.log("     You can assign roles later via the admin functions.");
  }

  console.log("\n✅ Roles assigned!");

  // ─── Save deployment info for frontend ───
  const deploymentInfo = {
    address: address,
    network: chainId === 80002n ? "polygon_amoy" : chainId === 137n ? "polygon_mainnet" : "localhost",
    chainId: Number(chainId),
    deployedAt: new Date().toISOString(),
  };

  const frontendDir = join(import.meta.dirname, "..", "frontend", "src");
  try {
    mkdirSync(frontendDir, { recursive: true });
  } catch { /* already exists */ }

  writeFileSync(
    join(frontendDir, "deployment.json"),
    JSON.stringify(deploymentInfo, null, 2)
  );
  console.log("\n📄 Deployment info saved to frontend/src/deployment.json");

  // Also copy the ABI
  const artifact = await hre.artifacts.readArtifact("SupplyChain");
  writeFileSync(
    join(frontendDir, "abi.json"),
    JSON.stringify(artifact.abi, null, 2)
  );
  console.log("📄 ABI saved to frontend/src/abi.json");

  console.log("\n═══════════════════════════════════════════");
  console.log("  🎉 Deployment complete!");
  console.log("═══════════════════════════════════════════\n");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
