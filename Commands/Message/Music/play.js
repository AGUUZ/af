"use strict";

const { PermissionFlagsBits, Message } = require("discord.js");
const JUGNU = require("../../../handlers/Client");
const yts = require("yt-search");

/**
 * @type {import("../../../handlers/Client")}
 */
module.exports = {
  name: "play",
  aliases: ["p", "song"],
  description: `Play your favorite song by name/link`,
  userPermissions: PermissionFlagsBits.Connect,
  botPermissions: PermissionFlagsBits.Connect,
  category: "Music",
  cooldown: 5,
  inVoiceChannel: true,
  inSameVoiceChannel: true,
  Player: false,
  djOnly: true,

  /**
   * @param {JUGNU} client
   * @param {Message} message
   * @param {String[]} args
   */
  run: async (client, message, args) => {
    try {
      const songQuery = args.join(" ").trim();

      if (!songQuery)
        return client.embed(
          message,
          `${client.config.emoji.ERROR} You need to provide a song name or link.`
        );

      // ✅ التأكد أن العضو في Voice Channel
      const voiceChannel = message.member.voice.channel;
      if (!voiceChannel)
        return client.embed(
          message,
          `${client.config.emoji.ERROR} You must join a voice channel first.`
        );

      let urlToPlay = songQuery;
      const isUrl = /^(https?:\/\/)/i.test(songQuery);

      if (!isUrl) {
        // 🔍 البحث على YouTube باستخدام yt-search
        const searchResult = await yts(songQuery);
        if (!searchResult || !searchResult.videos.length) {
          return client.embed(
            message,
            `${client.config.emoji.ERROR} No results found for: \`${songQuery}\``
          );
        }
        urlToPlay = searchResult.videos[0].url;
      }

      // ✅ تأكد أن أي اتصال صوتي غير مُدار من DisTube مُدمر قبل التشغيل
      if (client.destroyVoiceConnection) {
        await client.destroyVoiceConnection(message.guild.id).catch(() => {});
      }
      // ✅ تشغيل الأغنية مع تمرير metadata عشان الأحداث تشتغل مثل playSong
      await client.distube.play(voiceChannel, urlToPlay, {
        member: message.member,
        textChannel: message.channel,
        metadata: { message },
      });

      console.log(`🎵 Now playing: ${urlToPlay}`);
    } catch (err) {
      console.error("❌ Play command error:", err);
      client.embed(
        message,
        `${client.config.emoji.ERROR} An error occurred while trying to play the music:\n\`${err.message}\``
      );
    }
  },
};
