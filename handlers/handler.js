const { readdirSync, lstatSync } = require("fs");
const { slash } = require("../settings/config");
const JUGNU = require("./Client");

/**
 * @param {JUGNU} client
 */
module.exports = async (client) => {
  // ==========================
  // LOADING SLASH COMMANDS
  // ==========================
  try {
    const allSlashCommands = [];
    readdirSync("./Commands/Slash").forEach((dir) => {
      const fullPath = `./Commands/Slash/${dir}`;
      if (!lstatSync(fullPath).isDirectory()) return;

      const commands = readdirSync(fullPath).filter((f) => f.endsWith(".js"));
      for (const cmdFile of commands) {
        const command = require(`../Commands/Slash/${dir}/${cmdFile}`);
        if (command.name) {
          client.slashCommands.set(command.name, command);
          client.commands.set(command.name, command); // ← للـ slash commands
          allSlashCommands.push(command);
          
          // ✅ اضافة الـ category
          if (command.category && !client.scategories.includes(command.category)) {
            client.scategories.push(command.category);
          }
        } else {
          console.log(`${cmdFile} is not ready`);
        }
      }
    });
    console.log(`${client.slashCommands.size} Slash Commands Loaded`);

    client.on("ready", async () => {
      if (slash.global) {
        await client.application.commands.set(allSlashCommands);
      } else {
        const guild = client.guilds.cache.get(slash.guildID);
        if (guild) await guild.commands.set(allSlashCommands);
        await client.application.commands.set([]);
      }
    });
  } catch (e) {
    console.log("No slash commands loaded or folder empty.");
  }

  // ==========================
  // LOADING MESSAGE COMMANDS ✅
  // ==========================
  try {
    readdirSync("./Commands/Message").forEach((dir) => {
      const fullPath = `./Commands/Message/${dir}`;
      if (!lstatSync(fullPath).isDirectory()) return;

      const commands = readdirSync(fullPath).filter((f) => f.endsWith(".js"));
      for (const cmdFile of commands) {
        const command = require(`../Commands/Message/${dir}/${cmdFile}`);
        if (command.name) {
          // ✅ استخدم mcommands بدلاً من commands
          client.mcommands.set(command.name, command);
          
          if (command.aliases && Array.isArray(command.aliases)) {
            command.aliases.forEach((a) => client.aliases.set(a, command.name));
          }
          
          // ✅ اضافة الـ category
          if (command.category && !client.mcategories.includes(command.category)) {
            client.mcategories.push(command.category);
          }
        } else {
          console.log(`${cmdFile} is not ready`);
        }
      }
    });
    console.log(`${client.mcommands.size} Message Commands Loaded`);
  } catch (error) {
    console.log(error);
  }

  // ==========================
  // LOADING EVENTS
  // ==========================
  try {
    let eventCount = 0;
    readdirSync("./events")
      .filter((f) => f.endsWith(".js"))
      .forEach((eventFile) => {
        require(`../events/${eventFile}`);
        eventCount++;
      });
    console.log(`${eventCount} Events Loaded`);
  } catch (e) {
    console.log(e);
  }
};