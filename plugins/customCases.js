/**
 * ============================================================================
 *  HYBRID CASE-PLUGIN BRIDGE
 *  Want to paste classic `case 'cmd':` commands from WhatsApp bot groups?
 *  Drop them right inside the `switch (cmd)` below and run `.reload`!
 *  Zero restarts, zero crashes, works alongside the high-speed Plugin Engine.
 * ============================================================================
 */
async function handleCase({ sock, socket, msg, cmd, args, q, from, sender, reply, prefix, isOwner }) {
  switch (cmd) {
    case 'hi':
    case 'hello': {
      await reply(`👋 Hey *${msg.pushName}*! Type \`${prefix}menu\` to explore the Dual Interactive Panel.`);
      break;
    }

    case 'dice': {
      const roll = Math.floor(Math.random() * 6) + 1;
      await reply(`🎲 You rolled a *${roll}*!`);
      break;
    }

    // 👉 Paste your own `case 'mycmd': { ... break; }` snippets below:

    default:
      break;
  }
}

module.exports = { handleCase };
