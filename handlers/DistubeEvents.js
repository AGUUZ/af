"use strict";
const {
  EmbedBuilder,
  PermissionFlagsBits,
  ButtonInteraction,
} = require("discord.js");
const JUGNU = require("./Client");
const { check_dj, skip } = require("./functions");
let voiceMap = new Map();

/**
 * @param {JUGNU} client
 */
module.exports = async (client) => {
  client.distube.setMaxListeners(0);

  async function autoresume() {
    if (!client.autoresume) return;
    let guildIds = await client.autoresume.keys;
    if (!guildIds || !guildIds.length) return;
    
    for (const gId of guildIds) {
      let guild = client.guilds.cache.get(gId);
      if (!guild) await client.autoresume.delete(gId);
      let data = await client.autoresume.get(guild.id);
      if (!data) return;
      
      let voiceChannel = guild.channels.cache.get(data.voiceChannel);
      if (!voiceChannel && data.voiceChannel)
        voiceChannel =
          (await guild.channels.fetch(data.voiceChannel).catch(() => {})) ||
          false;
      
      if (
        !voiceChannel ||
        !voiceChannel.members ||
        voiceChannel.members.filter(
          (m) => !m.user.bot && !m.voice.deaf && !m.voice.selfDeaf
        ).size < 1
      ) {
        client.autoresume.delete(gId);
      }
      
      let textChannel = guild.channels.cache.get(data.textChannel);
      if (!textChannel)
        textChannel =
          (await guild.channels.fetch(data.textChannel).catch(() => {})) ||
          false;
      if (!textChannel) await client.autoresume.delete(gId);
      
      let tracks = data.songs;
      if (!tracks || !tracks[0]) continue;
      
      if (client.destroyVoiceConnection) {
        await client.destroyVoiceConnection(voiceChannel.guild.id).catch(() => {});
      }
      await client.distube.play(voiceChannel, tracks[0].url, {
        member: guild.members.cache.get(tracks[0].memberId) || guild.members.me,
        textChannel: textChannel,
      });
      
      let newQueue = client.distube.getQueue(guild.id);
      
      for (const track of tracks.slice(1)) {
        if (client.destroyVoiceConnection) {
          await client.destroyVoiceConnection(voiceChannel.guild.id).catch(() => {});
        }
        await client.distube.play(voiceChannel, track.url, {
          member: guild.members.cache.get(track.memberId) || guild.members.me,
          textChannel: textChannel,
          skip: true,
        });
      }
      
      await newQueue.setVolume(data.volume);
      if (data.repeatMode && data.repeatMode !== 0) {
        newQueue.setRepeatMode(data.repeatMode);
      }
      if (!data.playing) {
        newQueue.pause();
      }
      await newQueue.seek(data.currentTime);
      if (!data.playing) {
        newQueue.pause();
      }
      await client.autoresume.delete(newQueue.textChannel.guildId);
    }
  }

  client.on("ready", async () => {
    setTimeout(async () => await autoresume(), 2 * client.ws.ping);
  });

  // distube events
  try {
    // events
    client.distube.on("playSong", async (queue, song) => {
      const requester = song.metadata?.message?.author || song.user;
      const isAutoplay = song.metadata?.autoplay === true;
      
      // ✅ التحقق من القناة المخصصة للموسيقى
      let musicData = await client.music.get(`${queue.textChannel.guildId}.music`);
      let isMusicChannel = musicData && musicData.channel === queue.textChannel.id;
      
      // ✅ إرسال الرسالة
      const msg = await queue.textChannel.send({
        embeds: [
          new EmbedBuilder()
            .setColor('#2F3136')
            .setDescription(
              isAutoplay 
                ? `**🔄 Autoplay | Now Playing | [\`${song.name}\`](${song.url}) **\n*Playing similar songs automatically*`
                : `**-  Now Playing | [\`${song.name}\`](${song.url}) **`
            )
            .setImage(song.thumbnail)
            .setFooter({ 
              text: isAutoplay ? "Autoplay Mode" : (requester?.username || "Unknown"), 
              iconURL: requester?.displayAvatarURL?.() 
            }),
        ],
        components: [client.buttons(false)],
      });
      
      // ✅ حذف الرسالة بعد 5 ثواني فقط في قناة الموسيقى المخصصة
      if (isMusicChannel) {
        setTimeout(() => msg.delete().catch(() => {}), 5000);
      }
      
      try {
        await client.updateplayer(queue).catch(() => {});
        await client.updatequeue(queue).catch(() => {});
      } catch (e) {
        console.error("Error updating play/queue embeds:", e);
      }
    });

    client.distube.on("addSong", async (queue, song) => {
      let data = await client.music.get(`${queue.textChannel.guildId}.music`);
      if (data) {
        await client.updatequeue(queue).catch(() => {});
      }

      // ✅ التحقق من أن الأغنية مضافة من Autoplay
      const isAutoplay = queue.autoplay && queue.songs.length === 1;
      
      queue.textChannel
        .send({
          embeds: [
            new EmbedBuilder()
              .setColor(client.config.embed.color)
              .setThumbnail(song.thumbnail)
              .setDescription(
                isAutoplay 
                  ? `🔄 **Autoplay** | Added **[${song.name}](${song.url})** to the queue.`
                  : `☑ | Added **[${song.name}](${song.url})** to the queue.`
              ),
          ],
        })
        .then((msg) => {
          setTimeout(() => msg.delete().catch(() => {}), 5000);
        });
    });

    client.distube.on("addList", async (queue, playlist) => {
      let data = await client.music.get(`${queue.textChannel.guildId}.music`);
      if (data) {
        await client.updatequeue(queue);
        if (data.channel === queue.textChannel.id) return;
      }

      queue.textChannel
        .send({
          embeds: [
            new EmbedBuilder()
              .setColor(client.config.embed.color)
              .setAuthor({
                name: `Playlist Added to Queue`,
                iconURL: playlist.user.displayAvatarURL({ dynamic: true }),
                url: playlist.url,
              })
              .setThumbnail(playlist.thumbnail)
              .setDescription(`☑ | Added playlist \`${playlist.name}\` <@${playlist.user.id}>`)
              .setFooter(client.getFooter(playlist.user)),
          ],
        })
        .then((msg) => {
          setTimeout(() => msg.delete().catch(() => {}), 5000);
        });
    });

    client.distube.on("disconnect", async (queue) => {
      await client.autoresume.delete(queue.textChannel.guildId);
      await client.editPlayerMessage(queue.textChannel);
      
      // ✅ تحديث فوري للرسائل عند الانفصال
      setTimeout(async () => {
        await client.updateembed(client, queue.textChannel.guild);
      }, 500);
      
      let db = await client.music?.get(`${queue.textChannel.guildId}.vc`);
      if (db && db?.enable) {
        await client.joinVoiceChannel(queue.textChannel.guild);
      }
      
      let data = await client.music.get(`${queue.textChannel.guildId}.music`);
      if (data) {
        if (data.channel === queue.textChannel.id) return;
      }
      
      queue.textChannel
        .send({
          embeds: [
            new EmbedBuilder()
              .setColor(client.config.embed.color)
              .setDescription(
                `${client.config.emoji.ERROR} Disconnected From <#${voiceMap.get(
                  queue.textChannel.guildId
                )}> Voice Channel`
              ),
          ],
        })
        .then((msg) => {
          setTimeout(() => msg.delete().catch(() => {}), 5000);
        });
    });

    client.distube.on("error", async (channel, error) => {
      console.error("DisTube Error:", error);

      // channel can be a TextChannel or a Queue object depending on where the error originated
      let textChannel = null;
      try {
        if (channel && typeof channel.send === "function") {
          textChannel = channel;
        } else if (channel && channel.textChannel && typeof channel.textChannel.send === "function") {
          textChannel = channel.textChannel;
        } else if (channel && channel.channel && typeof channel.channel.send === "function") {
          textChannel = channel.channel;
        } else if (channel && channel.guild) {
          const q = client.distube.getQueue(channel.guild.id);
          if (q && q.textChannel && typeof q.textChannel.send === "function") textChannel = q.textChannel;
        }
      } catch (e) {
        console.error("Error resolving text channel for DisTube error:", e);
      }

      if (textChannel) {
        textChannel
          .send({
            embeds: [
              new EmbedBuilder()
                .setColor(client.config.embed.color)
                .setTitle(`Found a Error...`)
                .setDescription(String(error).substring(0, 3000)),
            ],
          })
          .then((msg) => {
            setTimeout(() => msg.delete().catch(() => {}), 5000);
          })
          .catch((e) => {
            console.error("Failed to send DisTube error message:", e);
          });
      } else {
        console.error("DisTube error but no text channel available to notify.");
      }
    });

    client.distube.on("noRelated", async (queue) => {
      // ✅ إذا لم يجد أغاني مشابهة، إيقاف الـ Autoplay
      queue.textChannel
        .send({
          embeds: [
            new EmbedBuilder()
              .setColor(client.config.embed.color)
              .setTitle(
                `No Related Song Found for \`${queue?.songs[0]?.name || "Unknown"}\``
              )
              .setDescription("Autoplay couldn't find similar songs. Try playing another song."),
          ],
        })
        .then((msg) => {
          setTimeout(() => msg.delete().catch(() => {}), 5000);
        });
      
      // ✅ إيقاف الـ Autoplay إذا فشل
      if (queue.autoplay) {
        queue.toggleAutoplay();
      }
    });

    client.distube.on("finishSong", async (queue, song) => {
      await client.editPlayerMessage(queue.textChannel);
    });

    client.distube.on("finish", async (queue) => {
      // ✅ إذا كان Autoplay مفعّل، نبحث عن أغنية مشابهة
      if (queue.autoplay) {
        try {
          const lastSong = queue.songs[0] || queue.previousSongs[queue.previousSongs.length - 1];
          
          if (lastSong) {
            console.log(`🔄 Autoplay: Searching for songs related to "${lastSong.name}"`);
            
            // ✅ البحث عن أغاني مشابهة باستخدام عدة استراتيجيات
            const yts = require("yt-search");
            
            // استراتيجية 1: البحث باسم الفنان + نوع الموسيقى
            let searchQuery = `${lastSong.uploader?.name || ""} music`;
            let results = await yts(searchQuery);
            
            // استراتيجية 2: إذا لم تنجح، ابحث بعنوان الأغنية
            if (!results || !results.videos || results.videos.length < 2) {
              searchQuery = `${lastSong.name} similar songs`;
              results = await yts(searchQuery);
            }
            
            // استراتيجية 3: البحث العام
            if (!results || !results.videos || results.videos.length < 2) {
              searchQuery = lastSong.name;
              results = await yts(searchQuery);
            }
            
            if (results && results.videos && results.videos.length > 1) {
              // ✅ فلترة النتائج لتجنب:
              // 1. نفس الأغنية
              // 2. الأغاني التي تم تشغيلها مؤخراً
              const playedIds = queue.previousSongs.slice(-10).map(s => s.id);
              const filteredVideos = results.videos.filter(video => 
                video.videoId !== lastSong.id && 
                !playedIds.includes(video.videoId) &&
                video.seconds > 60 && // على الأقل دقيقة
                video.seconds < 600 // أقل من 10 دقائق
              );
              
              if (filteredVideos.length > 0) {
                // ✅ اختيار أغنية عشوائية من أفضل 5 نتائج
                const randomIndex = Math.floor(Math.random() * Math.min(5, filteredVideos.length));
                const relatedSong = filteredVideos[randomIndex];
                
                console.log(`✅ Autoplay: Found "${relatedSong.title}" by ${relatedSong.author.name}`);
                
                // ✅ تشغيل الأغنية المشابهة
                const voiceChannel = queue.voiceChannel;
                if (voiceChannel) {
                  if (client.destroyVoiceConnection) {
                    await client.destroyVoiceConnection(voiceChannel.guild.id).catch(() => {});
                  }
                  await client.distube.play(voiceChannel, relatedSong.url, {
                    member: queue.songs[0]?.member || voiceChannel.guild.members.me,
                    textChannel: queue.textChannel,
                    metadata: { autoplay: true },
                  });
                  
                  // ✅ رسالة توضيحية
                  queue.textChannel.send({
                    embeds: [
                      new EmbedBuilder()
                        .setColor(client.config.embed.color)
                        .setDescription(
                          `🔄 **Autoplay** | Added **[${relatedSong.title}](${relatedSong.url})** by \`${relatedSong.author.name}\``
                        )
                        .setThumbnail(relatedSong.thumbnail)
                        .setFooter({ text: "Playing similar songs automatically" })
                    ],
                  }).then((msg) => {
                    setTimeout(() => msg.delete().catch(() => {}), 5000);
                  });
                }
              } else {
                throw new Error("No suitable songs found after filtering");
              }
            } else {
              throw new Error("No search results");
            }
          }
        } catch (error) {
          console.error("Autoplay Error:", error.message);
          
          // ✅ إذا فشل، حاول مرة أخرى بعد ثانية
          setTimeout(async () => {
            try {
              const lastSong = queue.previousSongs[queue.previousSongs.length - 1];
              if (lastSong && queue.autoplay) {
                const yts = require("yt-search");
                // بحث بسيط جداً
                const results = await yts(lastSong.uploader?.name || lastSong.name);
                
                if (results && results.videos && results.videos.length > 1) {
                  const randomIndex = Math.floor(Math.random() * Math.min(3, results.videos.length - 1)) + 1;
                  const song = results.videos[randomIndex];
                  
                  const voiceChannel = queue.voiceChannel;
                  if (voiceChannel) {
                    if (client.destroyVoiceConnection) {
                      await client.destroyVoiceConnection(voiceChannel.guild.id).catch(() => {});
                    }
                    await client.distube.play(voiceChannel, song.url, {
                      member: voiceChannel.guild.members.me,
                      textChannel: queue.textChannel,
                      metadata: { autoplay: true },
                    });
                  }
                } else {
                  // ✅ إذا فشل تماماً، إيقاف Autoplay
                  queue.autoplay = false;
                  queue.textChannel.send({
                    embeds: [
                      new EmbedBuilder()
                        .setColor(client.config.embed.wrongcolor)
                        .setDescription(
                          `${client.config.emoji.ERROR} **Autoplay Error**\n\n` +
                          `Couldn't find similar songs. Autoplay has been disabled.\n` +
                          `You can enable it again by typing \`autoplay\``
                        ),
                    ],
                  }).then((msg) => {
                    setTimeout(() => msg.delete().catch(() => {}), 8000);
                  });
                  
                  // تحديث الرسائل
                  setTimeout(async () => {
                    await client.updateembed(client, queue.textChannel.guild);
                    await client.editPlayerMessage(queue.textChannel);
                  }, 500);
                }
              }
            } catch (retryError) {
              console.error("Autoplay Retry Failed:", retryError.message);
              queue.autoplay = false;
            }
          }, 1000);
        }
      } else {
        // ✅ إذا لم يكن Autoplay مفعّل، تحديث الرسائل كالمعتاد
        setTimeout(async () => {
          await client.updateembed(client, queue.textChannel.guild);
          await client.editPlayerMessage(queue.textChannel);
        }, 500);
        
        queue.textChannel
          .send({
            embeds: [
              new EmbedBuilder()
                .setColor(client.config.embed.color)
                .setDescription(`Queue ended! | No more music to play`),
            ],
          })
          .then((msg) => {
            setTimeout(() => msg.delete().catch(() => {}), 5000);
          });
      }
    });

    client.distube.on("initQueue", async (queue) => {
      voiceMap.set(queue.textChannel.guildId, queue.voiceChannel.id);
      queue.volume = client.config.options.defaultVolume;
      
      /**
       * Autoresume Code
       */
      setInterval(async () => {
        let newQueue = client.distube.getQueue(queue.textChannel.guildId);
        let autoresume = await client.music.get(
          `${queue.textChannel.guildId}.autoresume`
        );
        if (newQueue && autoresume) {
          const buildTrack = (track) => {
            return {
              memberId: track.member.id,
              source: track.source,
              duration: track.duration,
              formattedDuration: track.formattedDuration,
              id: track.id,
              isLive: track.isLive,
              name: track.name,
              thumbnail: track.thumbnail,
              type: "video",
              uploader: track.uploader,
              url: track.url,
              views: track.views,
            };
          };
          
          await client.autoresume.ensure(queue.textChannel.guildId, {
            guild: newQueue.textChannel.guildId,
            voiceChannel: newQueue.voiceChannel
              ? newQueue.voiceChannel.id
              : null,
            textChannel: newQueue.textChannel ? newQueue.textChannel.id : null,
            songs:
              newQueue.songs && newQueue.songs.length > 0
                ? [...newQueue.songs].map((track) => buildTrack(track))
                : null,
            volume: newQueue.volume,
            repeatMode: newQueue.repeatMode,
            playing: newQueue.playing,
            currentTime: newQueue.currentTime,
            autoplay: newQueue.autoplay,
          });
          
          let data = await client.autoresume.get(newQueue.textChannel.guildId);
          if (!data) return;
          
          if (data?.guild != newQueue.textChannel.guildId) {
            await client.autoresume.set(
              `${newQueue.textChannel.guildId}.guild`,
              newQueue.textChannel.guildId
            );
          }
          if (
            data?.voiceChannel != newQueue.voiceChannel
              ? newQueue.voiceChannel.id
              : null
          ) {
            await client.autoresume.set(
              `${newQueue.textChannel.guildId}.voiceChannel`,
              newQueue.voiceChannel ? newQueue.voiceChannel.id : null
            );
          }
          if (
            data?.textChannel != newQueue.textChannel
              ? newQueue.textChannel.id
              : null
          ) {
            await client.autoresume.set(
              `${newQueue.textChannel.guildId}.textChannel`,
              newQueue.textChannel ? newQueue.textChannel.id : null
            );
          }

          if (data?.volume != newQueue.volume) {
            await client.autoresume.set(
              `${newQueue.textChannel.guildId}.volume`,
              newQueue.volume
            );
          }
          if (data?.repeatMode != newQueue.repeatMode) {
            await client.autoresume.set(
              `${newQueue.textChannel.guildId}.repeatMode`,
              newQueue.repeatMode
            );
          }
          if (data?.playing != newQueue.playing) {
            await client.autoresume.set(
              `${newQueue.textChannel.guildId}.playing`,
              newQueue.playing
            );
          }
          if (data?.currentTime != newQueue.currentTime) {
            await client.autoresume.set(
              `${newQueue.textChannel.guildId}.currentTime`,
              newQueue.currentTime
            );
          }
          if (data?.autoplay != newQueue.autoplay) {
            await client.autoresume.set(
              `${newQueue.textChannel.guildId}.autoplay`,
              newQueue.autoplay
            );
          }
          if (
            newQueue?.songs &&
            !arraysEqual(data?.songs, [...newQueue.songs])
          ) {
            await client.autoresume.set(
              `${newQueue.textChannel.guildId}.songs`,
              [...newQueue.songs].map((track) => buildTrack(track))
            );
          }

          function arraysEqual(a, b) {
            if (a === b) return true;
            if (a == null || b == null) return false;
            if (a.length !== b.length) return false;

            for (var i = 0; i < a.length; ++i) {
              if (a[i] !== b[i]) return false;
            }
            return true;
          }
        }
      }, 10000);
    });

    client.distube.on("searchCancel", async (message, quary) => {
      message.channel
        .send({
          embeds: [
            new EmbedBuilder()
              .setColor(client.config.embed.color)
              .setDescription(`I cant search \`${quary}\``),
          ],
        })
        .then((msg) => {
          setTimeout(() => msg.delete().catch(() => {}), 5000);
        });
    });

    client.distube.on("searchNoResult", async (message, quary) => {
      message.channel
        .send({
          embeds: [
            new EmbedBuilder()
              .setColor(client.config.embed.color)
              .setDescription(
                `${client.config.emoji.ERROR} No result found for \`${quary}\`!`
              ),
          ],
        })
        .then((msg) => {
          setTimeout(() => msg.delete().catch(() => {}), 5000);
        });
    });

    client.distube.on("empty", async (queue) => {
      await client.editPlayerMessage(queue.textChannel);
      let db = await client.music?.get(`${queue.textChannel.guildId}.vc`);
      if (db && db.enable) {
        await client.joinVoiceChannel(queue.textChannel.guild);
      } else {
        queue.stop().catch(() => {});
        
        // ✅ تحديث فوري للرسائل عند إفراغ القناة
        setTimeout(async () => {
          await client.updateembed(client, queue.textChannel.guild);
        }, 500);
        
        queue.textChannel
          .send({
            embeds: [
              new EmbedBuilder()
                .setColor(client.config.embed.color)
                .setDescription("Channel is empty. Leaving the channel"),
            ],
          })
          .then((msg) => {
            setTimeout(() => msg.delete().catch(() => {}), 5000);
          });
      }
    });
  } catch (e) {
    console.error(e);
  }

  // interaction handling
  try {
    client.on("interactionCreate", async (interaction) => {
      if (!interaction.guild || interaction.user.bot) return;
      if (interaction.isButton()) {
        // ✅ إصلاح خطأ Unknown interaction
        if (interaction.message.interaction && 
            interaction.message.interaction.id !== interaction.id) {
          return;
        }

        try {
          await interaction.deferUpdate().catch(() => {});
        } catch (e) {
          console.error('Error deferring update:', e.message);
          return;
        }

        const { customId, member } = interaction;
        let voiceMember = interaction.guild.members.cache.get(member.id);
        let channel = voiceMember.voice.channel;
        let queue = client.distube.getQueue(interaction.guildId);
        let checkDJ = await check_dj(
          client,
          interaction.member,
          queue?.songs[0]
        );

        switch (customId) {
          case "autoplay":
            {
              if (!channel) {
                return send(
                  interaction,
                  `** ${client.config.emoji.ERROR} You Need to Join Voice Channel**`
                );
              } else if (
                interaction.guild.members.me.voice.channel &&
                !interaction.guild.members.me.voice.channel.equals(channel)
              ) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} You Need to Join __My__ Voice Channel `
                );
              } else if (!queue) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} i am Not Playing Right Now `
                );
              } else if (checkDJ) {
                return send(
                  interaction,
                  `${client.config.emoji.ERROR} You are not DJ and also you are not song requester..`
                );
              } else {
                // ✅ تبديل حالة الـ Autoplay
                const newState = queue.toggleAutoplay();
                
                if (newState) {
                  return send(
                    interaction,
                    `${client.config.emoji.SUCCESS} Autoplay Enabled!\nWhen the queue ends, similar songs will play automatically.`
                  );
                } else {
                  return send(
                    interaction,
                    `${client.config.emoji.ERROR} Autoplay Disabled!\nThe bot will stop when the queue ends.`
                  );
                }
              }
            }
            break;
          case "skip":
            {
              if (!channel) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} ⛔ You must join a voice channel to do this.`
                );
              } else if (
                interaction.guild.members.me.voice.channel &&
                !interaction.guild.members.me.voice.channel.equals(channel)
              ) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} You Need to Join __My__ Voice Channel `
                );
              } else if (!queue) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} i am Not Playing Right Now `
                );
              } else if (checkDJ) {
                return send(
                  interaction,
                  `${client.config.emoji.SUCCESS} You are not DJ and also you are not song requester..`
                );
              } else {
                await skip(queue);
                return send(
                  interaction,
                  `${client.config.emoji.SUCCESS}  Song Skipped !!`
                );
              }
            }
            break;
          case "stop":
            {
              if (!channel) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} You Need to Join Voice Channel`
                );
              } else if (
                interaction.guild.members.me.voice.channel &&
                !interaction.guild.members.me.voice.channel.equals(channel)
              ) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} You Need to Join __My__ Voice Channel `
                );
              } else if (!queue) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} i am Not Playing Right Now `
                );
              } else if (checkDJ) {
                return send(
                  interaction,
                  `${client.config.emoji.SUCCESS} You are not DJ and also you are not song requester..`
                );
              } else {
                await queue.stop().catch(() => {});

                // Ensure any low-level voice connection is destroyed so bot can join/play later
                try {
                  if (client.destroyVoiceConnection) {
                    await client.destroyVoiceConnection(interaction.guild.id).catch(() => {});
                  }
                } catch (e) {}

                // ✅ تحديث الرسائل بعد Stop
                setTimeout(async () => {
                  await client.updateembed(client, interaction.guild);
                }, 500);

                return send(
                  interaction,
                  ` ${client.config.emoji.SUCCESS} Song Stoped and Left Channel !!.`
                );
              }
            }
            break;
          case "pauseresume":
            {
              if (!channel) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} You Need to Join Voice Channel`
                );
              } else if (
                interaction.guild.members.me.voice.channel &&
                !interaction.guild.members.me.voice.channel.equals(channel)
              ) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} You Need to Join __My__ Voice Channel `
                );
              } else if (!queue) {
                return send(
                  interaction,
                  ` ${client.config.emoji.ERROR} i am Not Playing Right Now `
                );
              } else if (checkDJ) {
                return send(
                  interaction,
                  `${client.config.emoji.SUCCESS} You are not DJ and also you are not song requester..`
                );
              } else if (queue.paused) {
                await queue.resume();
                return send(
                  interaction,
                  ` ${client.config.emoji.SUCCESS} Queue Resumed!! `
                );
              } else if (!queue.paused) {
                await queue.pause();
                return send(
                  interaction,
                  ` ${client.config.emoji.SUCCESS} Queue Paused !! `
                );
              }
            }
            break;
          case "loop":
            {
              if (!channel) {
                return send(
                  interaction,
                  `${client.config.emoji.ERROR} ⛔ You must join a voice channel to do this.`
                );
              } else if (
                interaction.guild.members.me.voice.channel &&
                !interaction.guild.members.me.voice.channel.equals(channel)
              ) {
                return send(
                  interaction,
                  `${client.config.emoji.ERROR} You Need to Join __My__ Voice Channel`
                );
              } else if (!queue) {
                return send(
                  interaction,
                  `${client.config.emoji.ERROR} i am Not Playing Right Now`
                );
              } else if (checkDJ) {
                return send(
                  interaction,
                  `${client.config.emoji.SUCCESS} You are not DJ and also you are not song requester..`
                );
              } else if (queue.repeatMode === 0) {
                await queue.setRepeatMode(1);
                return send(
                  interaction,
                  `${client.config.emoji.SUCCESS} Song Loop On !!`
                );
              } else if (queue.repeatMode === 1) {
                await queue.setRepeatMode(2);
                return send(
                  interaction,
                  `${client.config.emoji.SUCCESS} Queue Loop On !!`
                );
              } else if (queue.repeatMode === 2) {
                await queue.setRepeatMode(0);
                return send(
                  interaction,
                  ` ${client.config.emoji.SUCCESS} Loop Off !!`
                );
              }
            }
            break;
          default:
            break;
        }
      }
    });
  } catch (e) {
    console.log(e);
  }

  // ✅ request channel - دعم فقط في القناة المخصصة للموسيقى
  try {
    const yts = require("yt-search");
    client.on("messageCreate", async (message) => {
      if (!message.guild || !message.id || message.author.bot) return;

      // ✅ الحصول على بيانات قناة الموسيقى
      let data = await client.music.get(`${message.guild.id}.music`);
      if (!data || !data.channel) return;
      
      let musicchannel = message.guild.channels.cache.get(data.channel);
      if (!musicchannel) return;
      
      // ✅ فقط معالجة الرسائل في قناة الموسيقى
      if (message.channelId !== musicchannel.id) return;

      // ✅ حذف رسائل البوت بعد 3 ثواني (ما عدا الرسائل الثابتة)
      if (message.author.bot) {
        if (message.id != data.qmsg && message.id != data.pmsg) {
          setTimeout(() => message.delete().catch(() => {}), 3000);
        }
        return;
      }

      let songQuery = message.cleanContent.trim();
      if (!songQuery) return;

      // ✅ حذف رسالة المستخدم بعد ثانية
      if (message.id != data.qmsg && message.id != data.pmsg) {
        setTimeout(() => message.delete().catch(() => {}), 1000);
      }

      let voiceChannel = message.member.voice.channel;

      if (!message.guild.members.me.permissions.has(PermissionFlagsBits.Connect)) {
        return client.embed(
          message,
          `** ${client.config.emoji.ERROR} I don't Have Permission to Join Voice Channel **`
        );
      } else if (!voiceChannel) {
        return client.embed(
          message,
          `** ${client.config.emoji.ERROR} ⛔  You must join a voice channel to do this. **`
        );
      } else if (
        message.guild.members.me.voice.channel &&
        !message.guild.members.me.voice.channel.equals(voiceChannel)
      ) {
        return client.embed(
          message,
          `** ${client.config.emoji.ERROR} You Need to Join __MY__ Voice Channel **`
        );
      } else {
        try {
          let urlToPlay = songQuery;
          const isUrl = /^(https?:\/\/)/i.test(songQuery);
          
          // ✅ دعم YouTube Playlists
          const isYouTubePlaylist = /(?:youtube\.com\/playlist\?list=|[?&]list=)/i.test(songQuery);
          
          if (!isUrl && !isYouTubePlaylist) {
            // ✅ البحث عن الأغنية
            const searchResult = await yts(songQuery);
            if (!searchResult || !searchResult.videos.length) {
              return client.embed(
                message,
                `${client.config.emoji.ERROR} No results found for: \`${songQuery}\``
              );
            }
            urlToPlay = searchResult.videos[0].url;
          }

          // ✅ تشغيل الأغنية أو البلاي ليست
          if (client.destroyVoiceConnection) {
            await client.destroyVoiceConnection(voiceChannel.guild.id).catch(() => {});
          }
          await client.distube.play(voiceChannel, urlToPlay, {
            member: message.member,
            textChannel: message.channel,
            metadata: { message },
          });
          
          console.log(`🎵 Playing: ${urlToPlay}`);
        } catch (err) {
          console.error("❌ Request-channel play error:", err);
          client.embed(
            message,
            `${client.config.emoji.ERROR} An error occurred while trying to play the music:\n\`${err.message}\``
          );
        }
      }
    });
  } catch (e) {
    console.error(e);
  }

  /**
   * @param {ButtonInteraction} interaction
   * @param {*} string
   * @returns
   */
  async function send(interaction, string) {
    interaction
      .followUp({
        embeds: [
          new EmbedBuilder()
            .setColor(client.config.embed.color)
            .setDescription(`> ${string.substring(0, 3000)}`)
            .setFooter(client.getFooter(interaction.user)),
        ],
        ephemeral: true,
      })
      .catch(() => {});
  }
};