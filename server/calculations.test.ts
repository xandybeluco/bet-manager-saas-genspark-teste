import { describe, it, expect } from "vitest";
import { calculateBetImpact } from "./balanceCalculations";

describe("Balance Calculations - Comprehensive Validation", () => {
  describe("1. Normal Bet Validation", () => {
    it("should subtract stake when normal bet is placed (pending)", () => {
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 0,
        exchangeCommission: "4.5",
        isFreebet: 0,
        boostType: "none",
        finalOdds: "2.0",
        liability: "0",
        profit: "100",
        result: "pending",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(stakeImpact).toBe(-100); // Stake subtracted
      expect(profitImpact).toBe(0); // No profit yet
    });

    it("should add profit when normal bet wins (green)", () => {
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 0,
        exchangeCommission: "4.5",
        isFreebet: 0,
        boostType: "none",
        finalOdds: "2.0",
        liability: "0",
        profit: "100", // Return 200 - Stake 100 = Profit 100
        result: "green",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(stakeImpact).toBe(0); // No stake impact on green
      expect(profitImpact).toBe(100); // Profit added
    });

    it("should not change balance when normal bet loses (red)", () => {
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 0,
        exchangeCommission: "4.5",
        isFreebet: 0,
        boostType: "none",
        finalOdds: "2.0",
        liability: "0",
        profit: "0",
        result: "red",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(stakeImpact).toBe(0); // Stake already subtracted
      expect(profitImpact).toBe(0); // No profit
    });
  });

  describe("2. Exchange Bet Validation", () => {
    it("should subtract liability for lay bet (pending)", () => {
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "lay",
        isExchangeBet: 1,
        exchangeCommission: "4.5",
        isFreebet: 0,
        boostType: "none",
        finalOdds: "2.0",
        liability: "100", // (2.0 - 1) × 100 = 100
        profit: "100",
        result: "pending",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(stakeImpact).toBe(-100); // Liability subtracted
      expect(profitImpact).toBe(0);
    });

    it("should apply exchange commission on win (green)", () => {
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 1,
        exchangeCommission: "4.5",
        isFreebet: 0,
        boostType: "none",
        finalOdds: "2.0",
        liability: "0",
        profit: "100",
        result: "green",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      // Profit = 100 × (1 - 0.045) = 95.5
      expect(profitImpact).toBeCloseTo(95.5, 1);
    });
  });

  describe("3. Freebet Validation", () => {
    it("should NOT subtract stake for freebet (pending)", () => {
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 0,
        exchangeCommission: "4.5",
        isFreebet: 1,
        boostType: "none",
        finalOdds: "2.0",
        liability: "0",
        profit: "100",
        result: "pending",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(stakeImpact).toBe(0); // Stake NOT subtracted for freebet
      expect(profitImpact).toBe(0);
    });

    it("should add only profit for freebet win (green)", () => {
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 0,
        exchangeCommission: "4.5",
        isFreebet: 1,
        boostType: "none",
        finalOdds: "2.0",
        liability: "0",
        profit: "100", // (2.0 - 1) × 100 = 100
        result: "green",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(stakeImpact).toBe(0); // No stake impact
      expect(profitImpact).toBe(100); // Only profit added
    });

    it("should not change balance for freebet loss (red)", () => {
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 0,
        exchangeCommission: "4.5",
        isFreebet: 1,
        boostType: "none",
        finalOdds: "2.0",
        liability: "0",
        profit: "0",
        result: "red",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(stakeImpact).toBe(0); // No change
      expect(profitImpact).toBe(0); // No change
    });
  });

  describe("4. Odds Boost Validation", () => {
    it("should calculate profit with 25% boost", () => {
      // Original odds: 2.0, Boosted: 2.5
      // Profit = (2.5 - 1) × 100 = 150
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 0,
        exchangeCommission: "4.5",
        isFreebet: 0,
        boostType: "25",
        finalOdds: "2.5", // 2.0 × 1.25
        liability: "0",
        profit: "150", // (2.5 - 1) × 100
        result: "green",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(profitImpact).toBe(150); // Boosted profit
    });

    it("should calculate profit with 50% boost", () => {
      // Original odds: 2.0, Boosted: 3.0
      // Profit = (3.0 - 1) × 100 = 200
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 0,
        exchangeCommission: "4.5",
        isFreebet: 0,
        boostType: "50",
        finalOdds: "3.0", // 2.0 × 1.50
        liability: "0",
        profit: "200", // (3.0 - 1) × 100
        result: "green",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(profitImpact).toBe(200); // Boosted profit
    });
  });

  describe("5. Cancelled Bet Validation", () => {
    it("should reverse stake when bet is cancelled", () => {
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 0,
        exchangeCommission: "4.5",
        isFreebet: 0,
        boostType: "none",
        finalOdds: "2.0",
        liability: "0",
        profit: "0",
        result: "cancelled",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(stakeImpact).toBe(100); // Stake reversed
      expect(profitImpact).toBe(0);
    });

    it("should reverse liability when lay bet is cancelled", () => {
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "lay",
        isExchangeBet: 1,
        exchangeCommission: "4.5",
        isFreebet: 0,
        boostType: "none",
        finalOdds: "2.0",
        liability: "100",
        profit: "0",
        result: "cancelled",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(stakeImpact).toBe(100); // Liability reversed
      expect(profitImpact).toBe(0);
    });
  });

  describe("6. Complex Scenarios", () => {
    it("should handle freebet with boost correctly", () => {
      // Freebet with 30% boost
      // Original odds: 2.0, Boosted: 2.6
      // Profit = (2.6 - 1) × 100 = 160
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 0,
        exchangeCommission: "4.5",
        isFreebet: 1,
        boostType: "30",
        finalOdds: "2.6", // 2.0 × 1.30
        liability: "0",
        profit: "160", // (2.6 - 1) × 100
        result: "green",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(stakeImpact).toBe(0); // Freebet: no stake impact
      expect(profitImpact).toBe(160); // Boosted profit only
    });

    it("should handle exchange bet with boost and commission", () => {
      // Exchange bet with 25% boost
      // Original odds: 2.0, Boosted: 2.5
      // Profit = (2.5 - 1) × 100 = 150
      // After 4.5% commission: 150 × 0.955 = 143.25
      const bet = {
        id: 1,
        operationId: 1,
        bookmakerId: 1,
        odds: "2.0",
        stake: "100",
        betType: "back",
        isExchangeBet: 1,
        exchangeCommission: "4.5",
        isFreebet: 0,
        boostType: "25",
        finalOdds: "2.5", // 2.0 × 1.25
        liability: "0",
        profit: "150", // (2.5 - 1) × 100
        result: "green",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const { stakeImpact, profitImpact } = calculateBetImpact(bet);

      expect(profitImpact).toBeCloseTo(143.25, 1); // Boosted profit minus commission
    });
  });
});
