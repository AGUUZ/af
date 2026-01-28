const {
  Client,
  Collection,
  GatewayIntentBits,
  Partials,
  User,
  EmbedBuilder,
} = require("discord.js");

const fs = require("fs");
const { DisTube } = require("distube");
const { SpotifyPlugin } = require("@distube/spotify");
const { SoundCloudPlugin } = require("@distube/soundcloud");
const { YtDlpPlugin } = require("@distube/yt-dlp");
const ffmpeg = require("ffmpeg-static");
const { options } = require("../settings/config");

class JUGNU extends Client {
  constructor() {
    super({
      partials: [
        Partials.Channel,
        Partials.GuildMember,
        Partials.Message,
        Partials.User,
      ],
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
      ],
      shards: "auto",
      failIfNotExists: false,
      allowedMentions: {
        parse: ["everyone", "roles", "users"],
        repliedUser: false,
      },
    });

    this.events = new Collection();
    this.cooldowns = new Collection();
    
    // ✅ Collections للأوامر
    this.commands = new Collection(); // Slash commands
    this.slashCommands = new Collection();
    this.mcommands = new Collection(); // Message commands
    this.aliases = new Collection();
    
    // ✅ Categories
    this.scategories = []; // Slash categories
    this.mcategories = []; // Message categories
    
    this.temp = new Collection();
    this.config = require("../settings/config");

    // ✅ DisTube Configuration - متوافق مع DisTube 5.x
    this.distube = new DisTube(this, {
      emitNewSongOnly: true,
      emitAddSongWhenCreatingQueue: true,
      emitAddListWhenCreatingQueue: true,
      ffmpeg: { path: ffmpeg },
      // ✅ الإعدادات الصحيحة لـ DisTube 5.x
      savePreviousSongs: true, // ← مهم للـ Autoplay
      nsfw: false,
      plugins: [
        new SpotifyPlugin(),
        new SoundCloudPlugin(),
        new YtDlpPlugin({ update: false }),
      ],
    });
  }

  start(token) {
    ["handler", "DistubeEvents", "utils"].forEach((handler) => {
      require(`./${handler}`)(this);
    });
    this.login(token);
  }

  getFooter(user) {
    if (!options.embedFooter) return { text: " ", iconURL: " " };

    return {
      text: `-  ${user.username}`,
      iconURL: user.displayAvatarURL({ dynamic: true }),
    };
  }

  embed(interaction, data) {
    const user = interaction.user || interaction.author;

    const payload = {
      embeds: [
        new EmbedBuilder()
          .setColor(this.config.embed.color)
          .setDescription(`>>> ${data.substring(0, 3000)}`)
          .setFooter(this.getFooter(user)),
      ],
    };

    if (interaction.deferred) interaction.followUp(payload).catch(() => {});
    else interaction.reply(payload).catch(() => {});
  }
}

module.exports = JUGNU;