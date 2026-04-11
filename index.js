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
const CLIENT_ID = process.env.CLIENT_ID;
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY;

// ===== CLIENT =====
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

// ✅ Use OpenRouter (FREE)
const openai = new OpenAI({
  apiKey: OPENROUTER_KEY,
  baseURL: "https://openrouter.ai/api/v1"
});

// ===== MEMORY =====
const conversations = new Map();
let allowedChannel = null;

// ===== PERSONALITY =====
const SYSTEM_PROMPT = `
You are an advanced AI assistant inside Discord.

PERSONALITY:
- Smart, modern, natural (like ChatGPT)
- Friendly but not childish
- Slightly witty when appropriate
- Clear and helpful explanations

STYLE:
- Human-like tone
- Clean formatting
- No emojis unless user uses them

RULES:
- Be accurate
- If unsure, say "I'm not sure"
`;

// ===== COMMAND =====
const commands = [
  new SlashCommandBuilder()
    .setName('setchannel')
    .setDescription('Set the channel where the bot will respond')
];

const rest = new REST({ version: '10' }).setToken(TOKEN);

// Register slash command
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
client.on('clientReady', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

// ===== SLASH =====
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === 'setchannel') {
    allowedChannel = interaction.channelId;
    await interaction.reply(`Bot is now active in this channel.`);
  }
});

// ===== MESSAGE =====
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  if (allowedChannel && message.channel.id !== allowedChannel) return;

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
      model: "mistralai/mistral-7b-instruct", // ✅ FREE model
      messages: userMessages,
      temperature: 0.8
    });

    const reply = completion.choices[0].message.content;

    userMessages.push({
      role: "assistant",
      content: reply
    });

    // Limit memory
    if (userMessages.length > 20) {
      userMessages.splice(1, userMessages.length - 20);
    }

    await message.reply(reply);

  } catch (err) {
    console.error("FULL ERROR:", err);

    if (err.code === 429) {
      message.reply("Too many requests. Slow down a bit.");
    } else if (err.message?.includes("No auth credentials")) {
      message.reply("Missing API key (OPENROUTER_API_KEY).");
    } else {
      message.reply("AI error: " + err.message);
    }
  }
});

// ===== LOGIN =====
client.login(TOKEN);
