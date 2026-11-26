const fs = require('fs');
const path = require('path');
const config = require('../config');

const PLUGINS_DIR = path.join(process.cwd(), 'plugins');

const commandMap = new Map();
const uniquePlugins = [];
const categoryMap = new Map();
let customCaseHandler = null;

function clearState() {
  commandMap.clear();
  uniquePlugins.length = 0;
  categoryMap.clear();
  customCaseHandler = null;
}

function registerPlugin(plugin, filename) {
  if (!plugin || !plugin.name || typeof plugin.execute !== 'function') return;

  const category = (plugin.category || 'general').toLowerCase();
  // Respect live module enable/disable switches from One-Place Control Center
  if (config.MODULES && config.MODULES[category] === false) return;

  const entry = {
    name: plugin.name.toLowerCase(),
    aliases: (plugin.aliases || []).map((a) => a.toLowerCase()),
    category,
    desc: plugin.desc || 'No description',
    usage: plugin.usage || '',
    ownerOnly: Boolean(plugin.ownerOnly),
    groupOnly: Boolean(plugin.groupOnly),
    adminOnly: Boolean(plugin.adminOnly),
    botAdmin: Boolean(plugin.botAdmin),
    cooldownMs: plugin.cooldownMs || 1200,
    execute: plugin.execute,
    sourceFile: filename
  };

  uniquePlugins.push(entry);
  commandMap.set(entry.name, entry);
  for (const alias of entry.aliases) commandMap.set(alias, entry);

  if (!categoryMap.has(entry.category)) categoryMap.set(entry.category, []);
  categoryMap.get(entry.category).push(entry);
}

function loadPlugins() {
  clearState();
  if (!fs.existsSync(PLUGINS_DIR)) {
    fs.mkdirSync(PLUGINS_DIR, { recursive: true });
    return { count: 0, routes: 0, files: 0 };
  }

  const files = fs.readdirSync(PLUGINS_DIR).filter((f) => f.endsWith('.js')).sort();
  let loadedFiles = 0;

  for (const file of files) {
    const fullPath = path.join(PLUGINS_DIR, file);
    try {
      delete require.cache[require.resolve(fullPath)];
      const exported = require(fullPath);

      // Hybrid Case Bridge support (plugins/customCases.js)
      if (file === 'customCases.js' && typeof exported?.handleCase === 'function') {
        if (config.MODULES?.customCases !== false) {
          customCaseHandler = exported.handleCase;
        }
        if (Array.isArray(exported.plugins)) {
          for (const item of exported.plugins) registerPlugin(item, file);
        }
        loadedFiles++;
        continue;
      }

      const list = Array.isArray(exported) ? exported : [exported];
      for (const item of list) registerPlugin(item, file);
      loadedFiles++;
    } catch (err) {
      console.error(`[PLUGINS] Failed to load ${file}:`, err.message);
    }
  }

  console.log(`[PLUGINS] Loaded ${uniquePlugins.length} commands (${commandMap.size} routes) from ${loadedFiles} files.`);
  return { count: uniquePlugins.length, routes: commandMap.size, files: loadedFiles };
}

function getCommand(name) {
  if (!name) return null;
  return commandMap.get(String(name).toLowerCase()) || null;
}

function getCustomCaseHandler() {
  return customCaseHandler;
}

module.exports = {
  loadPlugins,
  getCommand,
  getCustomCaseHandler,
  getCategories: () => categoryMap,
  getAllPlugins: () => uniquePlugins
};
