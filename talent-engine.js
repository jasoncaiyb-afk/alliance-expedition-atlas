(() => {
  'use strict';

  const DEFAULT_RULES = {firstPointLevel:10, maxLevel:60, maxPoints:51, tierPoints:5};
  const CODE_FORMAT = /^1\.([a-zA-Z0-9_-]+)\.(\d{1,3})\.([0-9a-z]+)\.([0-9a-z-]*)$/;
  const numeric = Number.isInteger;

  function splitCode(code) {
    return typeof code === 'string' && code.length <= 1500 ? CODE_FORMAT.exec(code) : null;
  }

  function fingerprint(text) {
    // Protect positional share codes from being applied to different talents after a patch.
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function create(classData, options = {}) {
    const rules = {...DEFAULT_RULES, ...options};
    const {firstPointLevel, maxLevel, maxPoints, tierPoints} = rules;
    if (![firstPointLevel,maxLevel,maxPoints,tierPoints].every(n => numeric(n) && n > 0) ||
        firstPointLevel > maxLevel || maxLevel > 999) {
      throw Error('天赋等级规则不完整');
    }
    const classKey = String(classData.id);
    if (!/^[A-Za-z0-9_-]+$/.test(classKey) || !classData.trees?.length) {
      throw Error('职业或天赋树数据不完整');
    }

    const byId = new Map();
    const treeById = new Map();
    // Use an order independent of the order in the source JSON.
    const treeOrder = [...classData.trees].sort((a, b) =>
      String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0);
    for (const tree of treeOrder) {
      const key = String(tree.id);
      if (treeById.has(key)) throw Error('重复的天赋树编号');
      const talents = [...tree.talents].sort((a, b) => a.row - b.row || a.col - b.col ||
        (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
      const nodes = talents.map(talent => {
        const id = String(talent.id);
        if (byId.has(id) || !numeric(talent.row) || talent.row < 0 ||
            !numeric(talent.maxRank) || talent.maxRank < 1 || talent.maxRank > 35) {
          throw Error('重复或无效的天赋编号、层数或等级：' + id);
        }
        const gate = talent.gate ?? talent.row * tierPoints;
        if (!numeric(gate) || gate < 0) throw Error('无效的天赋层数门槛：' + id);
        const node = {...talent, id, tree, gate, requirements:(talent.requires || []).map(req =>
          typeof req === 'object' && req !== null
            ? {id:String(req.id), rank:req.rank} : {id:String(req)})};
        byId.set(id, node);
        return node;
      });
      treeById.set(key, nodes);
    }
    for (const talent of byId.values()) {
      for (const req of talent.requirements) {
        const prerequisite = byId.get(req.id);
        if (!prerequisite) throw Error('找不到前置天赋：' + req.id);
        req.rank ??= prerequisite.maxRank;
        if (!numeric(req.rank) || req.rank < 1 || req.rank > prerequisite.maxRank) {
          throw Error('无效的前置天赋等级：' + req.id);
        }
      }
    }
    const treeEntries = [...treeById.values()];
    const signature = fingerprint(JSON.stringify(treeEntries.map(nodes => nodes.map(n =>
      [n.id, n.maxRank, n.row, n.gate, n.requirements.map(r => [r.id,r.rank])]))));

    function budget(level) {
      if (!numeric(level) || level < 1 || level > maxLevel) return 0;
      return Math.min(maxPoints, Math.max(0, level - firstPointLevel + 1));
    }
    function rank(ranks, id) {
      return Object.hasOwn(ranks, id) ? ranks[id] : 0;
    }
    function spent(ranks) {
      return Object.values(ranks).reduce((sum, n) => sum + n, 0);
    }
    function treeSpent(ranks, treeId) {
      return (treeById.get(String(treeId)) || []).reduce((sum, n) => sum + rank(ranks,n.id), 0);
    }
    function minimumLevelFor(ranks) {
      const total = spent(ranks);
      return total ? firstPointLevel + total - 1 : 1;
    }
    function unmet(ranks, node) {
      const needed = node.gate;
      const earlier = treeById.get(String(node.tree.id))
        .reduce((sum, n) => n.row < node.row ? sum + rank(ranks,n.id) : sum, 0);
      if (earlier < needed) {
        return '需要在「' + node.tree.name + '」前 ' + node.row + ' 层投入 ' +
          needed + ' 点，还差 ' + (needed - earlier) + ' 点。';
      }
      const choices = node.requirements;
      if (choices.length && !choices.some(req => rank(ranks,req.id) >= req.rank)) {
        const names = choices.map(req => '「' + byId.get(req.id).name + '」达到 ' + req.rank + ' 级');
        return '需要' + names.join('或') + '。';
      }
      return '';
    }
    // A final layout can meet all of its own prerequisite checks and still be
    // impossible to build. In particular, two invested talents can refer to
    // one another after the only independent OR prerequisite is refunded.
    function unreachable(ranks) {
      const pending = Object.entries(ranks).filter(([, amount]) => amount > 0);
      const reached = Object.create(null);
      let remaining = pending;
      while (remaining.length) {
        const waiting = [];
        for (const [id, amount] of remaining) {
          if (unmet(reached,byId.get(id))) waiting.push([id,amount]);
          else reached[id] = amount;
        }
        if (waiting.length === remaining.length) return byId.get(waiting[0][0]);
        remaining = waiting;
      }
      return null;
    }
    function valid(ranks, level) {
      if (!numeric(level) || level < 1 || level > maxLevel ||
          !ranks || typeof ranks !== 'object' || Array.isArray(ranks)) return false;
      let total = 0;
      for (const [id, value] of Object.entries(ranks)) {
        const node = byId.get(id);
        if (!node || !numeric(value) || value < 0 || value > node.maxRank) return false;
        total += value;
      }
      return total <= budget(level) && !unreachable(ranks);
    }
    function withRank(ranks, id, nextRank) {
      const result = {...ranks};
      if (nextRank) result[id] = nextRank;
      else delete result[id];
      return result;
    }
    // The UI keeps valid builds. On removal check each invested talent, since a
    // refund can break a later tier without directly removing its prerequisite.
    function reason(ranks, id, level, delta = 1) {
      const node = byId.get(String(id));
      if (!node) return '找不到这个天赋。';
      const value = rank(ranks,node.id);
      if (delta === 1) {
        if (value >= node.maxRank) return '这个天赋已经点满。';
        if (level < firstPointLevel) return firstPointLevel + ' 级开始获得天赋点。';
        if (spent(ranks) >= budget(level)) return '当前没有剩余天赋点。';
        return unmet(ranks,node);
      }
      if (delta !== -1 || value < 1) return '没有可退的天赋点。';
      const smaller = withRank(ranks,node.id,value-1);
      const blocked = unreachable(smaller);
      return blocked ? '请先退回「' + blocked.name + '」的点数。' : '';
    }
    function change(ranks, id, delta, level) {
      const key = String(id);
      return reason(ranks,key,level,delta) ? ranks : withRank(ranks,key,rank(ranks,key)+delta);
    }
    function resetTree(ranks, treeId) {
      const nodes = treeById.get(String(treeId));
      if (!nodes) return ranks;
      const result = {...ranks};
      for (const node of nodes) delete result[node.id];
      return result;
    }
    function encode(ranks, level) {
      if (!valid(ranks,level)) return null;
      const segments = treeEntries.map(nodes =>
        nodes.map(node => rank(ranks,node.id).toString(36)).join('').replace(/0+$/, ''));
      return ['1',classKey,level,signature,segments.join('-')].join('.');
    }
    function decode(code) {
      const parts = splitCode(code);
      if (!parts || parts[1] !== classKey || parts[3] !== signature) return null;
      const level = Number(parts[2]);
      const segments = parts[4].split('-');
      if (segments.length !== treeEntries.length) return null;
      const ranks = {};
      for (let i = 0; i < segments.length; i++) {
        const nodes = treeEntries[i];
        if (segments[i].length > nodes.length) return null;
        for (let j = 0; j < segments[i].length; j++) {
          const value = parseInt(segments[i][j],36);
          if (value) ranks[nodes[j].id] = value;
        }
      }
      return valid(ranks,level) ? {level,ranks} : null;
    }
    return {rules, budget, spent, treeSpent, minimumLevelFor, valid, reason, change,
      canAdd:(ranks,id,level) => !reason(ranks,id,level,1),
      canRemove:(ranks,id) => !reason(ranks,id,maxLevel,-1),
      resetTree, encode, decode};
  }

  globalThis.GuideTalentEngine = Object.freeze({create, classId:code => splitCode(code)?.[1] || null});
})();
