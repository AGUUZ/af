const { Client } = require("discord.js");
const Enmap = require("enmap").default;

/**
 * @param {Client} client
 */
module.exports = async (client) => {
  // Initialize databases
  client.music = new Enmap({
    name: "music",
    dataDir: "./data",
  });

  client.autoresume = new Enmap({
    name: "autoresume",
    dataDir: "./data",
  });

  console.log("✅ Database connected successfully!");

  // delete data if guild left
  client.on("guildDelete", async (guild) => {
    if (!guild) return;
    try {
      let music = client.music.get(guild.id);
      if (!music) return;
      let requestchannel = guild.channels.cache.get(music?.music?.channel);
      if (requestchannel) {
        await requestchannel
          .delete(`Deleting ${client.user.username} Request Channel`)
          .catch((e) => null);
      }
      client.music.delete(guild.id);
    } catch (error) {
      console.error("Error deleting guild data:", error);
    }
  });
};