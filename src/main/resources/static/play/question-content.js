import { imageFrame } from "./image-viewer.js";

const sourceImage = / \[\[isa:(\d{2}-\d{2}-\d{2})\]\]$/;
const osSourceTag = / \[\d{6} (?:Quiz [123]|Midterm|Final) [QA]\d+\]$/;
// Transcribed from the source images. The imported OCR can confuse h1 with hl
// and miss entire attributes, so never present it as executable source text.
const verifiedCode = {
  "01-01-00": '<style>\n  h1 { color: red; }\n  h2 { color: red; }\n  p { color: red; }\n</style>',
  "01-01-01": "h1 h2 p { color: red; }",
  "01-01-02": "h1 + h2 + p { color: red; }",
  "01-01-03": "h1, h2, p { color: red; }",
  "01-01-04": "h1 > h2 > p { color: red; }",
  "01-02-01": '<p class="one" class="two">Text</p>',
  "01-02-02": '<p classes="one, two">Text</p>',
  "01-02-03": '<p classes="[one, two]">Text</p>',
  "01-02-04": '<p class="one two">Text</p>',
  "01-03-00": '<div id="container">\n  <p id="text">Text</p>\n</div>',
  "01-03-01": "#container { text-align: center; }",
  "01-03-02": "#text { text-align: center; }",
};
const singleChoice = document.createElement("p");
singleChoice.className = "question-kind";
singleChoice.textContent = "Single choice";

export function prepareQuestionLayout(question) {
  const frame = document.getElementById("question-capture");
  if (!singleChoice.isConnected) frame.prepend(singleChoice);
  singleChoice.hidden = Boolean(question.multiple);
  const prompt = question.text.replace(osSourceTag, "");
  frame.toggleAttribute("data-prose", prompt.length > 78 || prompt.includes("\n"));
  frame.toggleAttribute("data-media", sourceImage.test(prompt));
  frame.toggleAttribute("data-compact", question.choices.length === 4
    && question.choices.every(({ text }) => text.length <= 20 && !text.includes("\n")));
  frame.toggleAttribute("data-long-answers", question.choices.some(({ text }) =>
    text.length > 52 || text.includes("\n") || sourceImage.test(text)));
}

// Only highlight literal code, never interpret text from a quiz as markup.
function codeBlock(source) {
  const code = document.createElement("code");
  code.className = "source-code";
  const tokens = /("[^"\n]*"|'[^'\n]*'|<\/?[\w-]+|[\w-]+(?=\s*[:=])|\b(?:const|let|var|function|return|if|else|while|class|new|true|false|null|for|int|void|import|def|print)\b|\b\d+(?:\.\d+)?(?:px|em|rem|%)?)/g;
  for (const [number, line] of source.split(/\r?\n/).entries()) {
    const row = document.createElement("span");
    row.className = "code-line";
    row.dataset.line = number + 1;
    if (number) code.append("\n");
    for (const [index, token] of line.split(tokens).entries()) {
      if (index % 2 === 0) row.append(token);
      else {
        const span = document.createElement("span");
        span.className = /^['"]/.test(token) ? "code-string" : /^\d/.test(token) ? "code-number" : "code-keyword";
        span.textContent = token;
        row.append(span);
      }
    }
    code.append(row);
  }
  return code;
}

function renderText(element, text) {
  const parts = text.split(/```[\w+-]*\r?\n([\s\S]*?)```/g);
  if (parts.length > 1) {
    element.replaceChildren(...parts.map((part, index) =>
      index % 2 ? codeBlock(part.trimEnd()) : part));
  } else if (/^(?:[\w-]+:\s*[^;]+;|<\/?[a-z][^>]*>|(?:const|let|var)\s+\w+\s*=.+;)$/i.test(text)
      || (text.includes("\n") && /[{};]|=>/.test(text))) {
    element.replaceChildren(codeBlock(text));
  } else {
    element.textContent = text;
  }
}

export function renderQuestionContent(element, text) {
  // Older saved rounds may still contain the original OS source tag.
  text = text.replace(osSourceTag, "");
  const match = text.match(sourceImage);
  if (!match) {
    renderText(element, text);
    return;
  }

  const image = document.createElement("img");
  image.className = "question-source-image";
  image.src = `/isa/${match[1]}.png`;
  const code = verifiedCode[match[1]];
  const alt = text.slice(0, match.index);
  image.alt = code ? (match[1].endsWith("-00") ? alt.split(" <")[0] + " " : "") + code : alt;
  element.replaceChildren(imageFrame(image, code && codeBlock(code)));
}
