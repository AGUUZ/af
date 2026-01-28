const { ActivityType } = require("discord.js");
const { PREFIX } = require("../settings/config");
const client = require("../index");

client.on("ready", async () => {
  console.log(`${client.user.username} Is Online`);
  client.user.setActivity({
      name: `𝟕ʍɪɴᴜᴛᴇs ,, | ${PREFIX}help`,
      type: ActivityType.Listening,
  });


  // loading database
  await require("../handlers/Database")(client);

  // loading dashboard
  require("../server");

  client.guilds.cache.forEach(async (guild) => {
    await client.updateembed(client, guild);
  });
});
