import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatGroq } from "@langchain/groq";

import {
  HumanMessage,
  SystemMessage,
  AIMessage,
} from "@langchain/core/messages";

import { TavilySearch } from "@langchain/tavily";
import { createAgent } from "langchain";
import { queryRelevantChunks } from "./vector.service.js";

// Gemini model for chatbot answers
const Geminimodel = new ChatGoogleGenerativeAI({
  model: "gemini-3.1-flash-lite",
  apiKey: process.env.GOOGLE_GEMINI,
});

// Groq model for title generation
const Groqmodel = new ChatGroq({
  model: "openai/gpt-oss-20b",
  apiKey: process.env.GROQ_API_KEY,
  temperature: 0.3,
});

// Tavily search tool
const searchTool = new TavilySearch({
  maxResults: 3,
  tavilyApiKey: process.env.TAVILY_API_KEY,
});

// Image generation
export async function generateImage(prompt) {
  const encodedPrompt = encodeURIComponent(prompt);

  const imageUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=768&height=768&nologo=true`;

  return imageUrl;
}

// Gemini agent with web search
const agent = createAgent({
  model: Geminimodel,
  tools: [searchTool],
});

// Chat response generation
export async function* generateResponse(
  messages,
  chatId,
  hasPdf = false
) {
  const formattedMessages = messages.map((msg) =>
    msg.role === "user"
      ? new HumanMessage(msg.content)
      : new AIMessage(msg.content)
  );

  // RAG branch
  if (hasPdf) {
    const lastUserMessage = messages[messages.length - 1].content;

    const relevantChunks = await queryRelevantChunks(
      lastUserMessage,
      chatId
    );

    const context = relevantChunks.join("\n\n---\n\n");

    const ragPrompt = `Answer the question based only on the following context extracted from the uploaded PDF. If the answer isn't present in the context, say you don't have that information.

Context:
${context}

Question: ${lastUserMessage}`;

    const stream = await Geminimodel.stream([
      new HumanMessage(ragPrompt),
    ]);

    for await (const chunk of stream) {
      const content = chunk.content;

      if (typeof content === "string" && content) {
        yield content;
      }
    }

    return;
  }

  // Normal branch: Gemini agent + Tavily
  const stream = await agent.stream(
    { messages: formattedMessages },
    { streamMode: "messages" }
  );

  for await (const [messageChunk, metadata] of stream) {
    const content = messageChunk.content;

    if (typeof content === "string" && content) {
      yield content;
    }
  }
}

// Groq title generation
export async function generateTitle(message) {
  const response = await Groqmodel.invoke([
    new SystemMessage(
      "You are a title generator. Generate a very short title of maximum 5 words summarizing the user's message. Do not use quotes, punctuation, or any extra explanation. Only output the title text."
    ),
    new HumanMessage(message),
  ]);

  return typeof response.content === "string"
    ? response.content.trim()
    : "New Chat";
}
