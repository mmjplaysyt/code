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

// ✅ OpenRouter setup (FREE)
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
- Clear and helpful

STYLE:
- Talk like a human
- Clean and readable answers
- No emojis unless user uses them

RULES:
- Be accurate
- If unsure, say "I'm not sure"
`;

// ===== SLASH COMMAND =====
const commands = [
  new SlashCommandBuilder()
    .setName('setchannel')
    .setDescription('Set the channel where the bot responds')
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
client.on('clientReady', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

// ===== SLASH HANDLER =====
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === 'setchannel') {
    allowedChannel = interaction.channelId;
    await interaction.reply('Bot is now active in this channel.');
  }
});

// ===== MESSAGE HANDLER =====
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  // Restrict to set channel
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
      model: "meta-llama/llama-3-8b-instruct", // ✅ WORKING FREE MODEL
      messages: userMessages,
      temperature: 0.8
    });

    const reply = completion.choices[0].message.content;

    userMessages.push({
      role: "assistant",
      content: reply
    });

    // Limit memory to last 20 messages
    if (userMessages.length > 20) {
      userMessages.splice(1, userMessages.length - 20);
    }

    await message.reply(reply);

  } catch (err) {
    console.error("FULL ERROR:", err);

    if (err.status === 429) {
      message.reply("You're sending messages too fast. Slow down.");
    } else if (err.status === 401) {
      message.reply("Invalid or missing OpenRouter API key.");
    } else if (err.status === 404) {
      message.reply("Model not found. Try another free model.");
    } else {
      message.reply("AI error: " + err.message);
    }
  }
});

// ===== LOGIN =====
client.login(TOKEN);
