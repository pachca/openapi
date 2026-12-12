import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { Avatar, Button, Empty, FilterMulti, FormDialog, IconButton, Loading, Page, Badge, Textarea, Toolbar, confirm, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { MAX_LENGTH, TOPIC } from "../../shared/board";
import { useMe } from "../useMe";

export function Ideas() {
  const me = useMe();
  const [byVotes, setByVotes] = useState(false);
  const ideas = useQuery(api.ideas.list, { byVotes });
  const remove = useMutation(api.ideas.remove);
  // Голос виден сразу, сервер подтвердит его настоящим значением
  const vote = useMutation(api.ideas.vote).withOptimisticUpdate((store, { id }) => {
    const all = store.getQuery(api.ideas.list, { byVotes });
    if (all) store.setQuery(api.ideas.list, { byVotes }, all.map((x) => (x._id === id ? { ...x, voted: !x.voted, votes: x.votes + (x.voted ? -1 : 1) } : x)));
  });
  const [adding, setAdding] = useState(false);

  if (me === undefined) return <Page><Loading /></Page>;

  const ask = async (id: Id<"ideas">, text: string) => {
    const yes = await confirm({ title: "Удаление идеи", text: `Идея «${text}» и её голоса пропадут у всех. Действие нельзя отменить.`, confirm: "Удалить", danger: true });
    if (yes) await remove({ id });
  };

  return (
    <Page>
      <Toolbar actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Идея</Button>}>
        <Badge tone="blue">{TOPIC}</Badge>
        <FilterMulti label="Порядок" value={byVotes ? ["votes"] : []} onChange={(on) => setByVotes(on.length > 0)} options={{ votes: "Сначала популярные" }} />
      </Toolbar>
      {ideas === undefined ? (
        <Loading />
      ) : ideas.length === 0 ? (
        <Empty icon="lightbulb" title="Идей пока нет" description="Предложите первую" />
      ) : (
        <ul className="ideas">
          {ideas.map((idea) => (
            <li className="idea" key={idea._id}>
              <p>{idea.text}</p>
              <footer>
                <Avatar name={idea.authorName} size={28} />
                <Button className="vote" size="sm" aria-pressed={idea.voted} aria-label={`Голос за идею, сейчас голосов: ${idea.votes}`} onClick={() => vote({ id: idea._id })}>
                  👍 {idea.votes}
                </Button>
              </footer>
              {(idea.author === me.id || me.isAdmin) && <IconButton className="remove" icon="x" label="Удалить идею" onClick={() => ask(idea._id, idea.text)} />}
            </li>
          ))}
        </ul>
      )}
      {adding && <NewIdea onClose={() => setAdding(false)} />}
    </Page>
  );
}

function NewIdea({ onClose }: { onClose: () => void }) {
  const add = useMutation(api.ideas.add);
  const form = useForm({ text: "" });

  return (
    <FormDialog title="Новая идея" submit="Добавить" onSubmit={() => add(form.values)} onClose={onClose}>
      <Textarea label="Что предлагаете" required maxLength={MAX_LENGTH} {...form.field("text")} />
    </FormDialog>
  );
}
