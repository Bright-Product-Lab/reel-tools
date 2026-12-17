// @ts-check
/* Token wallet: an append-only ledger. The balance is always the sum of the entries;
   no mutable balance is stored anywhere (DATA-MODEL.md, PRODUCT-ARCHITECTURE.md).
   Phase 1 mock: entries live in this browser's localStorage. */
(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  else { root.TM = root.TM || {}; root.TM.tokens = api; }
})(typeof self !== 'undefined' ? self : this, function(){
  /** @typedef {'grant'|'spend'|'refund'|'bonus'|'purchase'} LedgerType */
  /**
   * @typedef {Object} TokenLedgerEntry
   * @property {string} id
   * @property {string} userId
   * @property {LedgerType} type
   * @property {number} amount      signed: spend is negative, everything else positive
   * @property {string} reason
   * @property {string=} referenceType
   * @property {string=} referenceId
   * @property {string} createdAt
   */
  const SIGN = {grant: 1, bonus: 1, purchase: 1, refund: 1, spend: -1};

  class InsufficientTokens extends Error{
    /** @param {number} need @param {number} have */
    constructor(need, have){ super('Not enough tokens: need ' + need + ', have ' + have); this.name = 'InsufficientTokens'; this.need = need; this.have = have; }
  }

  /**
   * @param {{load:()=>TokenLedgerEntry[]|null, save:(e:TokenLedgerEntry[])=>void}} storage
   * @param {{userId?:string, startGrant?:number, now?:()=>string, id?:()=>string}=} opts
   */
  function createWallet(storage, opts){
    const o = opts || {};
    const userId = o.userId || 'local-operator';
    const now = o.now || (() => new Date().toISOString());
    let n = 0;
    const id = o.id || (() => 'tx_' + Date.now().toString(36) + '_' + (n++).toString(36) + Math.random().toString(36).slice(2, 6));
    /** @type {TokenLedgerEntry[]} */
    let entries = (storage.load() || []).slice();
    const listeners = new Set();
    const persist = () => { storage.save(entries); listeners.forEach(fn => { try{ fn(api); }catch(e){} }); };

    /** @param {LedgerType} type @param {number} amount @param {string} reason @param {string=} referenceType @param {string=} referenceId */
    function record(type, amount, reason, referenceType, referenceId){
      if(!(type in SIGN)) throw new Error('Unknown ledger type: ' + type);
      const a = Math.abs(Math.round(Number(amount)));
      if(!isFinite(a)) throw new Error('Bad amount');
      /** @type {TokenLedgerEntry} */
      const e = {id: id(), userId, type, amount: SIGN[type] * a, reason: String(reason || type), createdAt: now()};
      if(referenceType) e.referenceType = referenceType;
      if(referenceId) e.referenceId = referenceId;
      entries.push(e);
      persist();
      return e;
    }
    const balance = () => entries.reduce((s, e) => s + e.amount, 0);
    const api = {
      userId,
      balance,
      entries: () => entries.slice(),
      canAfford: (/** @type {number} */ cost) => balance() >= cost,
      grant: (amount, reason, rt, rid) => record('grant', amount, reason, rt, rid),
      bonus: (amount, reason, rt, rid) => record('bonus', amount, reason, rt, rid),
      purchase: (amount, reason, rt, rid) => record('purchase', amount, reason, rt, rid),
      refund: (amount, reason, rt, rid) => record('refund', amount, reason, rt, rid),
      /** Spend: throws InsufficientTokens and records nothing when the balance is short. Cost 0 records nothing. */
      spend(amount, reason, rt, rid){
        const a = Math.abs(Math.round(Number(amount)));
        if(a === 0) return null;
        const have = balance();
        if(have < a) throw new InsufficientTokens(a, have);
        return record('spend', a, reason, rt, rid);
      },
      /** Run an action and spend only if it succeeds. A thrown or rejected action records nothing. */
      async spendOnSuccess(amount, reason, action, rt, rid){
        const a = Math.abs(Math.round(Number(amount)));
        if(balance() < a) throw new InsufficientTokens(a, balance());
        const result = await action();
        api.spend(a, reason, rt, rid);
        return result;
      },
      onChange(fn){ listeners.add(fn); return () => listeners.delete(fn); },
      /** First run on a device: one mock grant, recorded as a ledger entry. */
      ensureStartGrant(amount){ if(!entries.length) record('grant', amount, 'Starter tokens (mock)'); }
    };
    return api;
  }

  function localStorageAdapter(key){
    return {
      load(){ try{ const r = localStorage.getItem(key); return r ? JSON.parse(r) : []; }catch(e){ return []; } },
      save(v){ try{ localStorage.setItem(key, JSON.stringify(v)); }catch(e){} }
    };
  }
  function memoryAdapter(init){ let v = init || []; return {load: () => v, save: x => { v = x.slice(); }}; }

  return {createWallet, localStorageAdapter, memoryAdapter, InsufficientTokens};
});
