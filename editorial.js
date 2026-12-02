'use strict';

const editorialReader = (() => {
  const apiUrl = 'https://api.github.com/repos/jasoncaiyb-afk/alliance-expedition-atlas/contents/data/editorial.json';
  const localUrl = './data/editorial.json';
  const fields = {
    quests: new Set('name zone min level start end objective prereq reward classes extra source parent parents'.split(' ')),
    dungeons: new Set('name min max zone summary source'.split(' ')),
    routes: new Set('name min max zone summary steps source'.split(' ')),
    loot: new Set('name dungeon dungeonId boss category slot quality level classes roles use source'.split(' ')),
    gear: new Set('name level classes roles sourceType location benefit cost slot quality source'.split(' '))
  };
  const disallowed = new Set(['__proto__', 'prototype', 'constructor']);
  const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const isId = value => typeof value === 'string' && value.length > 0 && value.length <= 190 && !disallowed.has(value);

  function validPatch(group, patch) {
    if (!isRecord(patch)) return false;
    for (const [key, value] of Object.entries(patch)) {
      if (!fields[group].has(key)) return false;
      if (key === 'parents') {
        if (!Array.isArray(value) || !value.every(isId)) return false;
      } else if (key === 'steps') {
        if (!Array.isArray(value) || !value.every(step =>
          isRecord(step) && typeof step.title === 'string' && typeof step.body === 'string'
          && Array.isArray(step.questIds) && step.questIds.every(isId))) return false;
      } else if (key === 'extra') {
        if (typeof value !== 'boolean') return false;
      } else if (['min', 'max', 'level'].includes(key)) {
        if (value !== '' && (!Number.isInteger(value) || value < 0 || value > 100)) return false;
      } else if (typeof value !== 'string' || (key === 'name' && !value.trim())) return false;
    }
    return true;
  }

  function validate(value) {
    if (!isRecord(value) || value.schema !== 1 || !Number.isSafeInteger(value.generation)
        || value.generation < 0 || typeof value.initialized !== 'boolean' || !isRecord(value.changes)) return null;
    if (!value.initialized && (value.generation !== 0 || Object.keys(value.changes).length)) return null;
    for (const [group, records] of Object.entries(value.changes)) {
      if (!Object.hasOwn(fields, group) || !isRecord(records)) return null;
      if (!Object.entries(records).every(([id, patch]) => isId(id) && validPatch(group, patch))) return null;
    }
    return {schema: 1, generation: value.generation, initialized: value.initialized, changes: value.changes};
  }

  function decode(body) {
    if (body && body.encoding === 'base64' && typeof body.content === 'string') {
      const bytes = Uint8Array.from(atob(body.content.replace(/\s/g, '')), character => character.charCodeAt(0));
      return validate(JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)));
    }
    return validate(body);
  }

  async function fetchSnapshot(url, headers, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, {
        headers, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal
      });
      if (!response.ok) return null;
      return decode(await response.json());
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function previous(key) {
    try {
      return validate(JSON.parse(localStorage.getItem(key)));
    } catch {
      return null;
    }
  }

  async function read() {
    const directory = new URL('./', document.baseURI).pathname;
    const key = 'alliance-atlas/editorial/v1:' + directory;
    const query = '?ref=main&check=' + Date.now();
    const [api, local] = await Promise.all([
      fetchSnapshot(apiUrl + query, {Accept: 'application/vnd.github.raw+json'}, 4500),
      fetchSnapshot(localUrl, {Accept: 'application/json'}, 4500)
    ]);
    // Read after both requests so another tab's newer verified copy can also win.
    const cache = previous(key);
    let selected = null;
    for (const candidate of [api, local, cache]) {
      if (candidate?.initialized && (!selected || candidate.generation > selected.generation)) selected = candidate;
    }
    if (selected && (!cache?.initialized || selected.generation > cache.generation)) {
      try { localStorage.setItem(key, JSON.stringify(selected)); } catch { /* Reading still works without storage. */ }
    }
    let notice = '';
    if (selected && (!api?.initialized || api.generation < selected.generation)) {
      notice = '未能确认 GitHub 上的最新修订，当前显示已取得的第 ' + selected.generation + ' 版修订。';
    } else if (!selected) {
      notice = api && !api.initialized
        ? '主站修订尚未同步到这里，当前显示随站发布的攻略。'
        : '暂时无法核对最新修订，当前显示随站发布的攻略。';
    }
    return {changes: selected?.changes || {}, notice};
  }

  return {read};
})();
