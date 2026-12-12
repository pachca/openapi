import { Checkbox } from "./Checkbox.js";
import { Form } from "./Form.js";
import { RadioGroup } from "./RadioGroup.js";
import type { Base } from "./internal/base.js";
import { toOptions, type Options } from "./internal/options.js";
import { Field } from "./Field.js";

export interface Question {
  /** Чем вопрос отличается от других, ключ в `answers` */
  id: string;
  /** Текст вопроса */
  title: string;
  /** Варианты ответа словарём или массивом `{ value, label }` */
  options: Options;
  /** Можно выбрать несколько. @default false */
  multiple?: boolean;
}

export interface QuestionnaireProps extends Base<HTMLFormElement> {
  /** Вопросы по порядку */
  questions: readonly Question[];
  /** Ответы: на каждый вопрос список выбранных значений, пустой пока не отвечали */
  answers: Readonly<Record<string, readonly string[]>>;
  /** Выбрали или сняли ответ: новые ответы целиком */
  onAnswersChange: (answers: Record<string, string[]>) => unknown;
  /** Отправить. Кнопка недоступна, пока не на все вопросы есть ответ. Вернули промис: кнопка занята, отказ покажет строка над ней */
  onSubmit: () => unknown;
  /** Текст кнопки. @default "Ответить" */
  submit?: string;
}

/** Уточняющие вопросы с вариантами ответа: ассистенту не хватает данных, мастер из нескольких выборов. Один ответ на вопрос выбирают переключателем, несколько флажками. */
export function Questionnaire({ questions, answers, onAnswersChange, onSubmit, submit = "Ответить", className, style, id, ref }: QuestionnaireProps) {
  const set = (question: string, value: string[]) => onAnswersChange({ ...Object.fromEntries(Object.entries(answers).map(([key, list]) => [key, [...list]])), [question]: value });
  return (
    <Form ref={ref} id={id} className={className} style={style} submit={submit} onSubmit={onSubmit} disabled={questions.some((question) => !(answers[question.id]?.length))}>
      {questions.map((question) => {
        const options = toOptions(question.options);
        const chosen = answers[question.id] ?? [];
        return question.multiple ? (
          <Field key={question.id} label={question.title}>
            {/* Флажки с тем же шагом, что у переключателей RadioGroup: 16, под пальцем 24 */}
            <div className="pui-radios">
              {options.map((option) => (
                <Checkbox key={option.value} label={option.label} checked={chosen.includes(option.value)} onChange={(on) => set(question.id, on ? [...chosen, option.value] : chosen.filter((value) => value !== option.value))} />
              ))}
            </div>
          </Field>
        ) : (
          <RadioGroup key={question.id} label={question.title} options={options} value={chosen[0] ?? ""} onChange={(value) => set(question.id, [value])} />
        );
      })}
    </Form>
  );
}
