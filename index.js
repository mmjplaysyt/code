require('dotenv').config();

const { 
  Client, 
  GatewayIntentBits, 
  REST, 
  Routes, 
  SlashCommandBuilder 
} = require('discord.js');

const OpenAI = require('openai');

// ===== CONFIG =====
const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID; // Application ID
const OPENAI_KEY = process.env.OPENAI_API_KEY;

// ===== CLIENT =====
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

const openai = new OpenAI({ apiKey: OPENAI_KEY });

// ===== MEMORY STORAGE =====
const conversations = new Map(); // userId -> messages[]
let allowedChannel = null;

// ===== PERSONALITY =====
const SYSTEM_PROMPT = `
You are an advanced AI assistant inside Discord.

PERSONALITY:
- Smart, modern, and natural (like ChatGPT)
- Friendly but not childish
- Slightly witty when appropriate
- Clear and helpful explanations
- Avoid being robotic

STYLE:
- Speak like a real human
- Keep answers clean and readable
- Use light humor occasionally
- No emojis unless user uses them

RULES:
- Be accurate
- Don't hallucinate facts
- If unsure, say you’re not sure
`;

// ===== SLASH COMMAND =====
const commands = [
  new SlashCommandBuilder()
    .setName('setchannel')
    .setDescription('Set the channel where the bot will respond')
];

// ===== REGISTER COMMAND =====
const rest = new REST({ version: '10' }).setToken(TOKEN);

(async () => {
  try {
    await rest.put(
      Routes.applicationCommands(CLIENT_ID),
      { body: commands }
    );
    console.log('Slash command registered');
  } catch (err) {
    console.error(err);
  }
})();

// ===== READY =====
client.on('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

// ===== SLASH COMMAND HANDLER =====
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === 'setchannel') {
    allowedChannel = interaction.channelId;
    await interaction.reply(`Bot is now active in this channel.`);
  }
});

// ===== MESSAGE HANDLER =====
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  // Restrict channel
  if (allowedChannel && message.channel.id !== allowedChannel) return;

  // Optional trigger (remove if you want full auto)
  // if (!message.mentions.has(client.user)) return;

  const userId = message.author.id;

  if (!conversations.has(userId)) {
    conversations.set(userId, [
      { role: "system", content: SYSTEM_PROMPT }
    ]);
  }

  const userMessages = conversations.get(userId);

  userMessages.push({
    role: "user",
    content: message.content
  });

  try {
    await message.channel.sendTyping();

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: userMessages,
      temperature: 0.8
    });

    const reply = completion.choices[0].message.content;

    userMessages.push({
      role: "assistant",
      content: reply
    });

    // Limit memory (last 20 messages)
    if (userMessages.length > 20) {
      userMessages.splice(1, userMessages.length - 20);
    }

    await message.reply(reply);

  } catch (err) {
    console.error(err);
    message.reply("Something went wrong while talking to AI.");
  }
});

// ===== LOGIN =====
client.login(TOKEN);