import { features, firstVersion, how, improvements, plans, questions, REPO, scenarios, techs, why } from "./content";

const list = <T>(items: T[], html: (item: T, index: number) => string) => items.map(html).join("\n");

const parts: Record<string, string> = {
  repo: REPO,
  why: list(why, (text) => `<p>${text}</p>`),
  how,
  questions: list(questions, (q) => `<div><dt>${q.ask}</dt><dd>${q.answer}</dd></div>`),
  firstVersion,
  improvements: list(
    improvements,
    (e, i) => `<li id="${e.id}">
  <div class="round"><p>${i + 1}차 개선</p><h3>${e.title}</h3></div>
  <dl>
    <dt>써 보니</dt><dd>${e.found}</dd>
    <dt>바꾼 것</dt><dd><ul>${list(e.changed, (c) => `<li>${c}</li>`)}</ul></dd>
    <dt>달라진 점</dt><dd>${e.result}</dd>
  </dl>
</li>`,
  ),
  scenarios: list(
    scenarios,
    (s) => `<article class="scenario" id="${s.id}">
  <div>
    <h3>${s.title}</h3>
    <p>${s.situation}</p>
    <ol>${list(s.steps, (step) => `<li>${step}</li>`)}</ol>
  </div>
  <figure style="--w:${s.width};--h:${s.height}">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="./media/${s.media}-still.webp">
      <img src="./media/${s.media}.webp" data-still="./media/${s.media}-still.webp" width="${s.width}" height="${s.height}" alt="${s.alt}" loading="lazy">
    </picture>
    <button type="button" class="pause" hidden>멈추기</button>
  </figure>
</article>`,
  ),
  features: list(
    features,
    (f) => `<div><h3>${f.name}</h3><dl>${list(f.items, ([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)}</dl></div>`,
  ),
  plans: list(
    plans,
    (p, i) => `<article class="plan" id="${p.id}">
  <div class="round"><p>과제 ${i + 1}</p>${p.tag ? `<span>${p.tag}</span>` : ""}<h3>${p.title}</h3></div>
  <div>
    <p>${p.why}</p>
    ${list(p.what, (w) => `<p><strong>${w}</strong></p>`)}
    ${p.modes ? `<dl class="modes">${list(p.modes, (m) => `<div><dt>${m.names}</dt><dd>${m.how}</dd></div>`)}</dl>` : ""}
    ${
      p.example
        ? `<figure class="sketch">
      <p class="said"><b>${p.example.from}</b>${p.example.says}</p>
      <div class="ask"><p>${p.example.asks}</p><p class="entry">${p.example.entry}</p><p class="choices" aria-hidden="true"><span>등록하기</span><span>아니요</span></p></div>
      <figcaption>구상 중인 화면입니다. ${p.example.then}</figcaption>
    </figure>`
        : ""
    }
  </div>
</article>`,
  ),
  techs: list(techs, ([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`),
};

export function render(html: string) {
  const page = html.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (!(key in parts)) throw new Error(`content에 없는 이름: ${key}`);
    return parts[key];
  });
  const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice) throw new Error(`id가 겹칩니다: ${twice}. content.ts에서 다른 id를 쓰세요.`);
  return page;
}
