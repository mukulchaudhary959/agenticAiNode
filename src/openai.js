const API_URL = "https://api.openai.com/v1/responses";

export async function createResponse({ model, input, instructions, tools, previousResponseId }) {
  const body = { model, input, tools, instructions };
  if (previousResponseId) body.previous_response_id = previousResponseId;

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || `OpenAI API returned ${response.status}`);
  return data;
}

export function getFunctionCalls(response) {
  return (response.output || []).filter((item) => item.type === "function_call");
}

export function getOutputText(response) {
  if (response.output_text) return response.output_text;
  return (response.output || [])
    .flatMap((item) => item.content || [])
    .filter((item) => item.type === "output_text")
    .map((item) => item.text)
    .join("\n");
}
