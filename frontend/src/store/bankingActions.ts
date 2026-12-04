import { executeBankCommand, openOrynBankAccount, type BankCommand, type BankResult } from '../gameplay/Banking';
import { onOrynAccountOpened } from '../gameplay/OnboardingOrchestrator';
import { isWorldPaused } from '../integration/worldStateManager';
import { usePostalStore } from './usePostalStore';
import type { OSStoreState } from './useOSStore';

export interface BankingActions {
  bankAction: (command: BankCommand) => BankResult;
  openBankAccount: (maidOverride?: string) => BankResult;
}
export function createBankingActions(set: (update: (state: OSStoreState) => Partial<OSStoreState>) => void, get: () => OSStoreState): BankingActions {
  return {
    bankAction: command => {
      if (!get().isLoggedIn) return { ok: false, message: 'Log in before moving credits.' };
      if (isWorldPaused()) return { ok: false, message: 'Resume the world before moving credits.' };
      let result: BankResult = { ok: false, message: 'Transaction could not be completed.' };
      set(state => {
        const outcome = executeBankCommand(state.gameplay.player, command);
        result = { ok: outcome.ok, message: outcome.message, entry: outcome.entry };
        return outcome.player ? { gameplay: { ...state.gameplay, player: outcome.player } } : {};
      });
      return result;
    },
    openBankAccount: maidOverride => {
      if (!get().isLoggedIn) return { ok: false, message: 'Log in before opening an ORYN Vault account.' };
      let result: BankResult = { ok: false, message: 'Could not open ORYN Vault account.' };
      let openedMaid = '';
      let openedAccountNumber = '';
      let openedName = '';
      set(state => {
        const maid = maidOverride || state.gameplay.identity?.maid || state.gameplay.identity?.citizenId || '';
        const outcome = openOrynBankAccount(state.gameplay.player, maid);
        result = { ok: outcome.ok, message: outcome.message, entry: outcome.entry };
        if (outcome.ok && outcome.player) {
          openedMaid = maid;
          openedAccountNumber = outcome.player.bank?.accountNumber || `ORYN-${maid}`;
          openedName = outcome.player.name || 'Registered Citizen';
        }
        return outcome.player ? { gameplay: { ...state.gameplay, player: outcome.player } } : {};
      });
      if (result.ok && openedMaid) {
        onOrynAccountOpened({
          maid: openedMaid,
          displayName: openedName,
          accountNumber: openedAccountNumber,
          residentialAddress: usePostalStore.getState().residentialAddress,
        });
      }
      return result;
    },
  };
}
