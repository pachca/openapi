import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { Button, Card, Text } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

function useSecondsLeft(round: { endsAt: number; now: number } | null | undefined) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!round) return;
    const end = performance.now() + (round.endsAt - round.now);
    const tick = () => setLeft(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [round]);
  return left;
}

export function Countdown() {
  const round = useQuery(api.rounds.current);
  const start = useMutation(api.rounds.start);
  const answer = useMutation(api.rounds.answer);
  const left = useSecondsLeft(round);
  return (
    <Card title="Раунд" actions={<Button onClick={() => start()}>Начать</Button>}>
      {round && !round.done && (
        <>
          <Text size="lg">Осталось {left} с</Text>
          <Button onClick={() => answer({ id: round.id })}>Ответить</Button>
        </>
      )}
    </Card>
  );
}
