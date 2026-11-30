# Rich answers: message Markdown and files

Source: [Formatting answers](https://dev.pachca.com/guides/ai-agents/markdown.md).
The full list of inline constructs is in
[Text formatting](https://dev.pachca.com/guides/markdown.md).

## Pick the form

| Result                                                                          | Send as                              |
| ------------------------------------------------------------------------------- | ------------------------------------ |
| A short answer, a link, a code snippet                                          | Message text                         |
| A report, summary, review, meeting notes, anything with lists, tables, headings | An `.md` file                        |
| A diff of code                                                                  | An `.md` file with `diff` blocks     |
| A sequence or a scheme                                                          | An `.md` file with a `mermaid` block |
| An exact layout: dashboard, report with your own styling, email mock-up         | A self-contained `.html` file        |

## Message text

The `content` of a new or edited message is always Markdown — there is no flag
to turn on. Bold, italic, strikethrough, links, mentions, inline code and code
blocks work. Lists and tables are not recognized: `-`, `1.` and `|` stay in the
text as is. A quote loses its `>` and becomes plain text, and a heading becomes
a bold line without the hashes. Limit: 40,000 bytes of Markdown, about 20,000
Cyrillic characters.

## .md and .html files

An attached `.md` shows as a formatted card in the chat, and `.html`, `.txt` and `.json` open in a full-screen view: when each shows, the sizes, how to attach the file by API, CLI or MCP (a call over 4 MB is refused whole), and how to build a self-contained `.html` are in the `pachca-reports` skill.
