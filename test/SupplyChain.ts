import hre from "hardhat";
import { expect } from "chai";

describe("SupplyChain", function () {
  async function deployFixture() {
    const { ethers } = await hre.network.connect();
    const [admin, manufacturer, distributor, retailer] = await ethers.getSigners();

    const SupplyChain = await ethers.getContractFactory("SupplyChain");
    const supplyChain = await SupplyChain.deploy();
    await supplyChain.waitForDeployment();

    // Assign roles
    await (await supplyChain.assignRole(manufacturer.address, 1)).wait(); // Manufacturer
    await (await supplyChain.assignRole(distributor.address, 2)).wait();  // Distributor
    await (await supplyChain.assignRole(retailer.address, 3)).wait();    // Retailer

    return { supplyChain, admin, manufacturer, distributor, retailer, ethers };
  }

  describe("Role Management", function () {
    it("should set admin as deployer", async function () {
      const { supplyChain, admin } = await deployFixture();
      expect(await supplyChain.admin()).to.equal(admin.address);
    });

    it("should assign roles correctly", async function () {
      const { supplyChain, manufacturer, distributor, retailer } = await deployFixture();
      expect(await supplyChain.getRole(manufacturer.address)).to.equal(1n); // Manufacturer
      expect(await supplyChain.getRole(distributor.address)).to.equal(2n);  // Distributor
      expect(await supplyChain.getRole(retailer.address)).to.equal(3n);    // Retailer
    });

    it("should return role names", async function () {
      const { supplyChain, manufacturer, distributor, retailer } = await deployFixture();
      expect(await supplyChain.getRoleName(manufacturer.address)).to.equal("Manufacturer");
      expect(await supplyChain.getRoleName(distributor.address)).to.equal("Distributor");
      expect(await supplyChain.getRoleName(retailer.address)).to.equal("Retailer");
    });

    it("should revert if non-admin assigns roles", async function () {
      const { supplyChain, manufacturer, distributor } = await deployFixture();
      await expect(
        supplyChain.connect(manufacturer).assignRole(distributor.address, 1)
      ).to.be.revertedWith("SupplyChain: caller is not the admin");
    });

    it("should emit RoleAssigned event", async function () {
      const { supplyChain, ethers } = await deployFixture();
      const [, , , , newAddr] = await ethers.getSigners();
      await expect(supplyChain.assignRole(newAddr.address, 1))
        .to.emit(supplyChain, "RoleAssigned")
        .withArgs(newAddr.address, 1n);
    });
  });

  describe("Product Creation", function () {
    it("should allow manufacturer to create a product", async function () {
      const { supplyChain, manufacturer } = await deployFixture();

      const tx = await supplyChain.connect(manufacturer).createProduct("Widget A", "Factory Mumbai");
      await tx.wait();

      const product = await supplyChain.getProduct(1);
      expect(product.id).to.equal(1n);
      expect(product.name).to.equal("Widget A");
      expect(product.origin).to.equal("Factory Mumbai");
      expect(product.currentOwner).to.equal(manufacturer.address);
      expect(product.status).to.equal(0n); // Created
    });

    it("should revert if non-manufacturer tries to create", async function () {
      const { supplyChain, distributor } = await deployFixture();
      await expect(
        supplyChain.connect(distributor).createProduct("Widget B", "Origin")
      ).to.be.revertedWith("SupplyChain: caller does not have the required role");
    });

    it("should increment product count", async function () {
      const { supplyChain, manufacturer } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("P1", "O1")).wait();
      await (await supplyChain.connect(manufacturer).createProduct("P2", "O2")).wait();

      expect(await supplyChain.productCount()).to.equal(2n);
    });

    it("should emit ProductCreated event", async function () {
      const { supplyChain, manufacturer } = await deployFixture();

      await expect(supplyChain.connect(manufacturer).createProduct("Widget C", "Factory Delhi"))
        .to.emit(supplyChain, "ProductCreated")
        .withArgs(1n, "Widget C", "Factory Delhi", manufacturer.address, () => true);
    });

    it("should record initial shipment event", async function () {
      const { supplyChain, manufacturer } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget D", "Factory Chennai")).wait();

      const history = await supplyChain.getShipmentHistory(1);
      expect(history.length).to.equal(1);
      expect(history[0].location).to.equal("Factory Chennai");
      expect(history[0].handler).to.equal(manufacturer.address);
      expect(history[0].status).to.equal(0n); // Created
    });
  });

  describe("Role-Based Transfer (Manufacturer → Distributor → Retailer)", function () {
    it("should allow manufacturer to transfer to distributor", async function () {
      const { supplyChain, manufacturer, distributor } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget E", "Origin")).wait();
      await (
        await supplyChain.connect(manufacturer).transferProduct(
          1, distributor.address, "Warehouse A", "Shipped via truck"
        )
      ).wait();

      const product = await supplyChain.getProduct(1);
      expect(product.currentOwner).to.equal(distributor.address);
      expect(product.status).to.equal(1n); // InTransit
    });

    it("should allow distributor to transfer to retailer", async function () {
      const { supplyChain, manufacturer, distributor, retailer } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget F", "Origin")).wait();
      await (
        await supplyChain.connect(manufacturer).transferProduct(
          1, distributor.address, "Warehouse", "Shipped"
        )
      ).wait();
      await (
        await supplyChain.connect(distributor).transferProduct(
          1, retailer.address, "Store Location", "Last mile delivery"
        )
      ).wait();

      const product = await supplyChain.getProduct(1);
      expect(product.currentOwner).to.equal(retailer.address);
    });

    it("should revert manufacturer transferring to retailer directly", async function () {
      const { supplyChain, manufacturer, retailer } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget G", "Origin")).wait();

      await expect(
        supplyChain.connect(manufacturer).transferProduct(
          1, retailer.address, "Loc", "Notes"
        )
      ).to.be.revertedWith("SupplyChain: manufacturer can only transfer to distributor");
    });

    it("should revert distributor transferring to manufacturer", async function () {
      const { supplyChain, manufacturer, distributor } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget H", "Origin")).wait();
      await (
        await supplyChain.connect(manufacturer).transferProduct(
          1, distributor.address, "Warehouse", "Shipped"
        )
      ).wait();

      await expect(
        supplyChain.connect(distributor).transferProduct(
          1, manufacturer.address, "Loc", "Notes"
        )
      ).to.be.revertedWith("SupplyChain: distributor can only transfer to retailer");
    });

    it("should emit ProductTransferred event", async function () {
      const { supplyChain, manufacturer, distributor } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget I", "Origin")).wait();

      await expect(
        supplyChain.connect(manufacturer).transferProduct(
          1, distributor.address, "Port", "Sea freight"
        )
      )
        .to.emit(supplyChain, "ProductTransferred")
        .withArgs(1n, manufacturer.address, distributor.address, "Port", () => true);
    });

    it("should revert transfer to zero address", async function () {
      const { supplyChain, manufacturer, ethers } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget J", "Origin")).wait();

      await expect(
        supplyChain.connect(manufacturer).transferProduct(1, ethers.ZeroAddress, "Loc", "Notes")
      ).to.be.revertedWith("SupplyChain: transfer to zero address");
    });

    it("should revert transfer to self", async function () {
      const { supplyChain, manufacturer } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget K", "Origin")).wait();

      await expect(
        supplyChain.connect(manufacturer).transferProduct(1, manufacturer.address, "Loc", "Notes")
      ).to.be.revertedWith("SupplyChain: cannot transfer to self");
    });

    it("should add transfers to shipment history", async function () {
      const { supplyChain, manufacturer, distributor } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget L", "Origin")).wait();
      await (
        await supplyChain.connect(manufacturer).transferProduct(
          1, distributor.address, "Hub X", "Express"
        )
      ).wait();

      const history = await supplyChain.getShipmentHistory(1);
      expect(history.length).to.equal(2);
      expect(history[1].location).to.equal("Hub X");
      expect(history[1].notes).to.equal("Express");
    });
  });

  describe("Status Update", function () {
    it("should update product status forward", async function () {
      const { supplyChain, manufacturer, distributor } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget M", "Origin")).wait();
      await (
        await supplyChain.connect(manufacturer).transferProduct(
          1, distributor.address, "Loc", "Notes"
        )
      ).wait();

      // Distributor marks as Delivered
      await (
        await supplyChain.connect(distributor).updateStatus(1, 2, "Dest City", "Arrived safely")
      ).wait();

      const product = await supplyChain.getProduct(1);
      expect(product.status).to.equal(2n); // Delivered
    });

    it("should revert backward status change", async function () {
      const { supplyChain, manufacturer, distributor } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget N", "Origin")).wait();
      await (
        await supplyChain.connect(manufacturer).transferProduct(
          1, distributor.address, "Loc", "Notes"
        )
      ).wait();

      // Try to set back to Created (0) from InTransit (1)
      await expect(
        supplyChain.connect(distributor).updateStatus(1, 0, "Loc", "Notes")
      ).to.be.revertedWith("SupplyChain: status can only move forward");
    });

    it("should emit StatusUpdated event", async function () {
      const { supplyChain, manufacturer } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("Widget O", "Origin")).wait();

      await expect(supplyChain.connect(manufacturer).updateStatus(1, 1, "Route", "Moving"))
        .to.emit(supplyChain, "StatusUpdated")
        .withArgs(1n, 0n, 1n, "Route", () => true);
    });
  });

  describe("View Functions", function () {
    it("should revert getProduct for invalid ID", async function () {
      const { supplyChain } = await deployFixture();

      await expect(supplyChain.getProduct(999)).to.be.revertedWith(
        "SupplyChain: product does not exist"
      );
    });

    it("should return paginated products", async function () {
      const { supplyChain, manufacturer } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("P1", "O1")).wait();
      await (await supplyChain.connect(manufacturer).createProduct("P2", "O2")).wait();
      await (await supplyChain.connect(manufacturer).createProduct("P3", "O3")).wait();

      const page = await supplyChain.getProducts(1, 2);
      expect(page.length).to.equal(2);
      expect(page[0].name).to.equal("P1");
      expect(page[1].name).to.equal("P2");
    });

    it("should handle offset beyond product count", async function () {
      const { supplyChain, manufacturer } = await deployFixture();

      await (await supplyChain.connect(manufacturer).createProduct("P1", "O1")).wait();

      const page = await supplyChain.getProducts(100, 10);
      expect(page.length).to.equal(0);
    });
  });

  describe("Full Supply Chain Flow", function () {
    it("should complete Manufacturer → Distributor → Retailer → Verified", async function () {
      const { supplyChain, manufacturer, distributor, retailer } = await deployFixture();

      // 1. Manufacturer creates product
      await (await supplyChain.connect(manufacturer).createProduct(
        "Organic Coffee Beans", "Farm in Coorg, Karnataka"
      )).wait();

      let product = await supplyChain.getProduct(1);
      expect(product.status).to.equal(0n); // Created

      // 2. Manufacturer ships to Distributor
      await (await supplyChain.connect(manufacturer).transferProduct(
        1, distributor.address, "Mumbai Warehouse", "Truck shipment #TK-2024"
      )).wait();

      product = await supplyChain.getProduct(1);
      expect(product.status).to.equal(1n);  // InTransit
      expect(product.currentOwner).to.equal(distributor.address);

      // 3. Distributor marks as delivered and transfers to Retailer
      await (await supplyChain.connect(distributor).updateStatus(
        1, 2, "Delhi Distribution Center", "Arrived at distribution center"
      )).wait();

      product = await supplyChain.getProduct(1);
      expect(product.status).to.equal(2n); // Delivered

      await (await supplyChain.connect(distributor).transferProduct(
        1, retailer.address, "Delhi → Bangalore", "Express courier"
      )).wait();

      product = await supplyChain.getProduct(1);
      expect(product.currentOwner).to.equal(retailer.address);

      // 4. Retailer verifies the product
      await (await supplyChain.connect(retailer).updateStatus(
        1, 3, "Retail Store, Bangalore", "Quality verified, product authentic"
      )).wait();

      product = await supplyChain.getProduct(1);
      expect(product.status).to.equal(3n); // Verified

      // 5. Check full shipment history
      const history = await supplyChain.getShipmentHistory(1);
      expect(history.length).to.equal(5);
      expect(history[0].notes).to.equal("Product created and registered on-chain");
      expect(history[4].notes).to.equal("Quality verified, product authentic");
    });
  });
});
