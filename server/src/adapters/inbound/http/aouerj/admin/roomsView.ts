import type { RoomSegment } from '../../../../../modules/rooms/domain.ts';
import type { ReviewedRoom } from '../../../../../modules/rooms/ports.ts';
import { positionOf, tabHref, type PageContext } from './context.ts';
import { ago, count, when } from './format.ts';
import { html } from './html.ts';
import { personCard } from './people.ts';
import {
  emptyPreview,
  emptyState,
  icon,
  listPanel,
  preview,
  programMonitor,
  row,
  take,
} from './pieces.ts';
import { shell } from './shell.ts';

/* As salas que a turma anota: quem disse cada uma, e tirar da lista. */

/** Quantas pessoas a prévia abre; as outras só contam. */
const PEOPLE = 20;

const WEEKDAYS = ['', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

/** 860 → "14:20". */
const clock = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

/** "5098 F, depois LEE 09 (16:10)"; variando, "5098 F ou LEE 09". */
function roomsText(segments: readonly RoomSegment[], start: number) {
  return segments
    .map(({ from, rooms }, index) => {
      const text = rooms.join(' ou ');
      if (index) return `depois ${text} (${clock(from)})`;
      return from > start ? `${text} (${clock(from)})` : text;
    })
    .join(', ');
}

/** "Disciplina 508, turma 1 · qui, 14:20". */
const classText = (room: ReviewedRoom) =>
  `Disciplina ${room.subject}, turma ${room.classNumber} · ${WEEKDAYS[room.day] ?? ''}, ${clock(room.start)}`;

export function roomsPage(
  ctx: PageContext,
  {
    rooms,
    selected,
  }: { rooms: ReviewedRoom[]; selected: ReviewedRoom | undefined },
) {
  const { base, now, csrf } = ctx;
  const href = (id: string) => tabHref(base, 'salas', '', '', id);
  const ids = rooms.map(room => room.id);

  const roomPreview = (room: ReviewedRoom) => {
    const index = ids.indexOf(room.id);
    const next = ids[index + 1] ?? ids[index - 1] ?? null;
    const rest = room.said.length - PEOPLE;
    const left = html`<h1 class="ttl">
        ${roomsText(room.segments, room.start)}
      </h1>
      <div class="sub">
        <span class="tag">${icon('door_front', true)}${classText(room)}</span
        ><span>${room.term}</span
        ><span
          >${count(room.said.length, 'aluno disse', 'alunos disseram')}</span
        >${room.others ? html`<span>${count(room.others, 'outra resposta', 'outras respostas')} nessa aula</span>` : null}
      </div>
      <h3 class="sec">Quem disse</h3>
      ${room.said.slice(0, PEOPLE).map(({ student, at }) =>
        personCard({
          base,
          student: ctx.people.get(student),
          facts: ctx.facts,
          now,
          role: when(at, now),
          back: href(room.id),
          missing: 'aluno não encontrado',
        }),
      )}
      ${rest > 0 ? html`<p class="lede">e mais ${rest}</p>` : null}`;
    return preview({
      id: '',
      what: 'na lista',
      position: positionOf(ids, room.id, href),
      body: html`<div class="pv-grid">
        <div>${left}</div>
        <div>
          ${programMonitor({
            liveUntil: 'até o fim do período',
            card: html`<div class="app-card">
              <div class="ac-t">
                ${icon('door_front')}${roomsText(room.segments, room.start)}
              </div>
              <div class="ac-m">
                ${count(room.said.length, 'colega', 'colegas')}
              </div>
            </div>`,
            caption: 'A turma vê a sala e quantos disseram, não quem.',
          })}
        </div>
      </div>`,
      dock: html`<span class="gap"></span>${take({
          action: `${base}/admin/salas/${encodeURIComponent(room.id)}/tirar`,
          csrf,
          why: 'Some agora para a turma toda. Quem anotou pode anotar de novo.',
          label: 'Segure para tirar da lista',
          final: true,
          hidden: next
            ? html`<input type="hidden" name="proximo" value="${next}" />`
            : undefined,
        })}`,
    });
  };

  return shell({
    base,
    csrf,
    counts: ctx.counts,
    area: 'salas',
    title: 'Salas',
    summary: html`<span
      >${count(rooms.length, 'sala na lista', 'salas na lista')}</span
    >`,
    body: html`<div class="desk">
      ${listPanel({
        id: 'salas',
        countLine: rooms.length ? 'a dita por último primeiro' : 'vazia',
        cuts: true,
        body: rooms.length
          ? html`${rooms.map(room =>
              row({
                href: href(room.id),
                selected: room === selected,
                lamp: null,
                title: roomsText(room.segments, room.start),
                meta: `${classText(room)} · ${count(room.said.length, 'aluno', 'alunos')}`,
                age: ago(room.said[0].at, now),
              }),
            )}`
          : emptyState('task_alt', 'Nenhuma sala anotada'),
      })}
      ${selected ? roomPreview(selected) : emptyPreview('Nada aqui agora')}
    </div>`,
    banner: ctx.banner,
    flash: ctx.flash,
    palette: ctx.palette,
  });
}
