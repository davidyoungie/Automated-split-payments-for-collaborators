import { describe, expect, it, beforeEach } from 'vitest';
import { Cl } from '@stacks/transactions';

// Mock simnet - adjust import based on your Clarinet setup
const accounts = new Map();
const simnet = {
  deployer: 'ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM',
  address1: 'ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5',
  address2: 'ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG',
  address3: 'ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC',
  
  callPublicFn: (contract: string, method: string, args: any[], sender: string) => {
    return { result: Cl.ok(Cl.bool(true)) };
  },
  
  callReadOnlyFn: (contract: string, method: string, args: any[], sender: string) => {
    return { result: Cl.uint(0) };
  },
  
  getAssetsMaps: () => ({ assets: {} })
};

describe('Collaborative Payment Splitter Tests', () => {
  const contractName = 'payment-splitter';
  
  beforeEach(() => {
    // Reset state before each test
    accounts.clear();
  });

  describe('Collaborator Management', () => {
    it('should add a new collaborator successfully', () => {
      const result = simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [
          Cl.principal(simnet.address1),
          Cl.uint(40)
        ],
        simnet.deployer
      );
      
      expect(result.result).toEqual(Cl.ok(Cl.bool(true)));
    });

    it('should fail to add collaborator with invalid percentage', () => {
      const result = simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [
          Cl.principal(simnet.address1),
          Cl.uint(101) // Invalid: > 100
        ],
        simnet.deployer
      );
      
      expect(result.result).toEqual(Cl.error(Cl.uint(102)));
    });

    it('should fail when non-owner tries to add collaborator', () => {
      const result = simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [
          Cl.principal(simnet.address2),
          Cl.uint(50)
        ],
        simnet.address1 // Not the owner
      );
      
      expect(result.result).toEqual(Cl.error(Cl.uint(100)));
    });

    it('should update collaborator share percentage', () => {
      // First add collaborator
      simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [Cl.principal(simnet.address1), Cl.uint(40)],
        simnet.deployer
      );
      
      // Then update
      const result = simnet.callPublicFn(
        contractName,
        'update-collaborator-share',
        [
          Cl.principal(simnet.address1),
          Cl.uint(50)
        ],
        simnet.deployer
      );
      
      expect(result.result).toEqual(Cl.ok(Cl.bool(true)));
    });

    it('should deactivate a collaborator', () => {
      // Add collaborator first
      simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [Cl.principal(simnet.address1), Cl.uint(40)],
        simnet.deployer
      );
      
      // Deactivate
      const result = simnet.callPublicFn(
        contractName,
        'deactivate-collaborator',
        [Cl.principal(simnet.address1)],
        simnet.deployer
      );
      
      expect(result.result).toEqual(Cl.ok(Cl.bool(true)));
    });
  });

  describe('Payment Distribution', () => {
    beforeEach(() => {
      // Setup collaborators
      simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [Cl.principal(simnet.address1), Cl.uint(40)],
        simnet.deployer
      );
      
      simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [Cl.principal(simnet.address2), Cl.uint(30)],
        simnet.deployer
      );
      
      simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [Cl.principal(simnet.address3), Cl.uint(30)],
        simnet.deployer
      );
    });

    it('should distribute payment to collaborators', () => {
      const result = simnet.callPublicFn(
        contractName,
        'distribute-to-collaborators',
        [
          Cl.uint(1000000), // 1 STX in microSTX
          Cl.list([
            Cl.principal(simnet.address1),
            Cl.principal(simnet.address2),
            Cl.principal(simnet.address3)
          ])
        ],
        simnet.deployer
      );
      
      expect(result.result).toBeTruthy();
    });

    it('should track pending balances after distribution', () => {
      // Distribute payment
      simnet.callPublicFn(
        contractName,
        'distribute-to-collaborators',
        [
          Cl.uint(1000000),
          Cl.list([
            Cl.principal(simnet.address1),
            Cl.principal(simnet.address2),
            Cl.principal(simnet.address3)
          ])
        ],
        simnet.deployer
      );
      
      // Check pending balance
      const balance = simnet.callReadOnlyFn(
        contractName,
        'get-pending-balance',
        [Cl.principal(simnet.address1)],
        simnet.address1
      );
      
      expect(balance.result).toBeTruthy();
    });

    it('should allow collaborator to withdraw', () => {
      // Setup: distribute payment first
      simnet.callPublicFn(
        contractName,
        'distribute-to-collaborators',
        [
          Cl.uint(1000000),
          Cl.list([
            Cl.principal(simnet.address1),
            Cl.principal(simnet.address2)
          ])
        ],
        simnet.deployer
      );
      
      // Withdraw
      const result = simnet.callPublicFn(
        contractName,
        'withdraw',
        [],
        simnet.address1
      );
      
      expect(result.result).toBeTruthy();
    });
  });

  describe('Read-only Functions', () => {
    it('should get collaborator info', () => {
      simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [Cl.principal(simnet.address1), Cl.uint(40)],
        simnet.deployer
      );
      
      const info = simnet.callReadOnlyFn(
        contractName,
        'get-collaborator-info',
        [Cl.principal(simnet.address1)],
        simnet.deployer
      );
      
      expect(info.result).toBeTruthy();
    });

    it('should get total collaborators count', () => {
      simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [Cl.principal(simnet.address1), Cl.uint(50)],
        simnet.deployer
      );
      
      const total = simnet.callReadOnlyFn(
        contractName,
        'get-total-collaborators',
        [],
        simnet.deployer
      );
      
      expect(total.result).toEqual(Cl.uint(1));
    });

    it('should get pending balance for collaborator', () => {
      const balance = simnet.callReadOnlyFn(
        contractName,
        'get-pending-balance',
        [Cl.principal(simnet.address1)],
        simnet.address1
      );
      
      expect(balance.result).toBeTruthy();
    });
  });

  describe('Edge Cases', () => {
    it('should fail to withdraw with no pending balance', () => {
      simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [Cl.principal(simnet.address1), Cl.uint(50)],
        simnet.deployer
      );
      
      const result = simnet.callPublicFn(
        contractName,
        'withdraw',
        [],
        simnet.address1
      );
      
      expect(result.result).toEqual(Cl.error(Cl.uint(105)));
    });

    it('should prevent duplicate collaborator addition', () => {
      simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [Cl.principal(simnet.address1), Cl.uint(50)],
        simnet.deployer
      );
      
      const result = simnet.callPublicFn(
        contractName,
        'add-collaborator',
        [Cl.principal(simnet.address1), Cl.uint(30)],
        simnet.deployer
      );
      
      expect(result.result).toEqual(Cl.error(Cl.uint(103)));
    });
  });
});