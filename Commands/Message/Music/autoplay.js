const { Message, PermissionFlagsBits, EmbedBuilder } = require("discord.js");
const JUGNU = require("../../../handlers/Client");
const { Queue } = require("distube");

module.exports = {
  name: "autoplay",
  aliases: ["ap", "auto"],
  description: `toggle autoplay on/off - plays similar songs automatically`,
  userPermissions: PermissionFlagsBits.Connect,
  botPermissions: PermissionFlagsBits.Connect,
  category: "Music",
  cooldown: 5,
  inVoiceChannel: true,
  inSameVoiceChannel: true,
  Player: true,
  djOnly: true,

  /**
   *
   * @param {JUGNU} client
   * @param {Message} message
   * @param {String[]} args
   * @param {String} prefix
   * @param {Queue} queue
   */
  run: async (client, message, args, prefix, queue) => {
    // ✅ التحقق من وجود Queue
    if (!queue) {
      return client.embed(
        message,
        `${client.config.emoji.ERROR} No music is playing right now!`
      );
    }

    // ✅ تبديل حالة الـ Autoplay
    const currentState = queue.autoplay;
    queue.autoplay = !currentState;
    const newState = queue.autoplay;
    
    if (newState) {
      message.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(client.config.embed.color)
            .setTitle(`🔄 Autoplay Enabled!`)
            .setDescription(
              `When the queue ends, I will automatically search and play similar songs.\n\n` +
              `**How it works:**\n` +
              `🎵 Searches for songs similar to the last played track\n` +
              `👤 Prioritizes same artist/channel\n` +
              `🎼 Matches music genre and style\n` +
              `🔀 Adds variety to prevent repetition`
            )
            .addFields([
              {
                name: "Current Song",
                value: `\`${queue.songs[0]?.name || "Unknown"}\``,
                inline: true
              },
              {
                name: "Queue Length",
                value: `\`${queue.songs.length}\` songs`,
                inline: true
              },
              {
                name: "Status",
                value: `🟢 **Autoplay ON**`,
                inline: true
              }
            ])
            .setFooter(client.getFooter(message.author))
        ]
      });
    } else {
      message.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(client.config.embed.wrongcolor)
            .setTitle(`⏹️ Autoplay Disabled!`)
            .setDescription(
              `The bot will stop playing when the queue ends.\n\n` +
              `You can enable it anytime by typing \`${prefix}autoplay\``
            )
            .addFields([
              {
                name: "Current Song",
                value: `\`${queue.songs[0]?.name || "Unknown"}\``,
                inline: true
              },
              {
                name: "Queue Length",
                value: `\`${queue.songs.length}\` songs`,
                inline: true
              },
              {
                name: "Status",
                value: `🔴 **Autoplay OFF**`,
                inline: true
              }
            ])
            .setFooter(client.getFooter(message.author))
        ]
      });
    }
  },
};