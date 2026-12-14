import { definePreview, fail } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";

const long = "Купить воду в офис и заказать новый кулер: старый течёт уже вторую неделю, а заявку в хозотдел так никто и не взял";
let next = 3;
const notes = [
  { _id: 1, _creationTime: Date.now() - 3_600_000, owner: "1", text: "Созвон" },
  { _id: 2, _creationTime: Date.now() - 86_400_000, owner: "1", text: long, editedAt: Date.now() - 7_200_000 },
];

export default definePreview(api, {
  data: {
    notes: {
      list: () => [...notes].sort((a, b) => b._creationTime - a._creationTime),
      add: ({ text }, { actor }) => {
        if (!text.trim()) return fail("bad_text", "Напишите от 1 до 200 символов");
        notes.push({ _id: next, _creationTime: Date.now(), owner: actor.id, text: text.trim() });
        return next++;
      },
      update: ({ id, text }) => {
        if (!text.trim()) return fail("bad_text", "Напишите от 1 до 200 символов");
        const note = notes.find((n) => n._id === id);
        if (note) Object.assign(note, { text: text.trim(), editedAt: Date.now() });
      },
      remove: ({ id }) => { const i = notes.findIndex((n) => n._id === id); if (i >= 0) notes.splice(i, 1); },
    },
  },
  shots: [
    { path: "/notes", name: "notes" },
    { path: "/notes", name: "new", click: ["Заметка"] },
    { path: "/notes", name: "note", click: [long] },
    { path: "/notes", name: "edit", click: [long, "Редактировать"] },
    { path: "/notes", name: "empty", data: { notes: { list: [] } } },
  ],
});
