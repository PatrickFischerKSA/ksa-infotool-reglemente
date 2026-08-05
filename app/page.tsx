"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import documents from "./reglements.json";

type Doc = (typeof documents)[number];

const synonymGroups = [
  ["absenz", "abwesen", "fehlen", "fehlzeit", "krank", "krankheit", "arzt", "dispens", "urlaub", "freistell", "beurlaub", "ferien", "ferienverlängerung", "ferienverlaengerung", "weihnachtsferien", "familienurlaub", "schulfrei"],
  ["note", "noten", "bewertung", "leistung", "zeugnis", "promotion", "durchschnitt", "prüfung", "examen", "matura", "abschluss"],
  ["übertritt", "eintritt", "aufnahme", "austritt", "wiedereintritt", "schulwechsel", "schule wechseln"],
  ["ausland", "auslandsjahr", "sprachaufenthalt", "fremdsprache", "austausch"],
  ["profil", "schwerpunktfach", "spf", "ergänzungsfach", "ef", "bilingual", "zweisprachig"],
  ["maturaarbeit", "matura-arbeit", "ma", "facharbeit", "fa", "fachmaturaarbeit", "fma", "abschlussarbeit", "plagiat", "ki", "künstliche intelligenz", "chatgpt"],
  ["reise", "bildungsreise", "klassenreise", "exkursion", "lager", "ausflug"],
  ["informatik", "it", "ict", "it-sicherheit", "sicherheit", "computer", "laptop", "byod", "passwort", "cyber", "datenschutz", "software"],
  ["raum", "zimmer", "gebäude", "hausordnung", "schulordnung", "rauch", "zigarette", "sportanlage", "turnhalle"],
  ["lehrperson", "lehrer", "lehrerin", "klassenlehrperson", "klassenlehrer", "mentor", "fachvorstand", "rektor", "prorektor", "schulleitung"],
  ["gebühr", "kosten", "bezahlen", "spesen", "entschädigung", "vergünstigung", "rabatt"],
  ["nachteilsausgleich", "namn", "lernbeeinträchtigung", "dyslexie", "legasthenie", "adhs"],
  ["kommunikation", "information", "mitteilung", "informationspflicht", "maturazeitung", "schulkonferenz"],
  ["instrument", "instrumentalunterricht", "sologesang", "musikunterricht"],
  ["praktikum", "orientierungspraktikum", "berufspraxis"],
];

const stopWords = new Set(["ich", "die", "der", "das", "ein", "eine", "einen", "ist", "sind", "und", "oder", "zu", "zur", "zum", "von", "für", "mit", "wie", "was", "wenn", "darf", "muss", "kann", "wir", "man", "meine", "mein", "bei", "an", "auf", "über", "im", "in", "ksa", "schule", "schulisch", "frage", "beachten", "regel", "regeln", "reglement"]);

function normalize(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9äöüß]+/g, " ").trim();
}

function termsFor(question: string) {
  const normalized = normalize(question);
  const base = normalized.split(/\s+/).filter((w) => w.length > 1 && !stopWords.has(w));
  const tokens = new Set(normalized.split(/\s+/));
  const expanded = new Set(base);
  synonymGroups.forEach((group) => {
    const matches = group.some((word) => {
      const candidate = normalize(word);
      if (candidate.includes(" ")) return normalized.includes(candidate);
      if (candidate.length <= 3) return tokens.has(candidate);
      return [...tokens].some((token) => {
        if (token === candidate) return true;
        if (candidate.length < 5 || !token.startsWith(candidate)) return false;
        return /^(e|en|er|ern|es|s|ung|ungen)$/.test(token.slice(candidate.length));
      });
    });
    if (matches) group.forEach((word) => {
      const candidate = normalize(word);
      // Kurze Kürzel dürfen nur gewichten, wenn sie tatsächlich eingegeben wurden.
      if (candidate.length > 3 || tokens.has(candidate)) expanded.add(candidate);
    });
  });
  return [...expanded];
}

function scoreDoc(doc: Doc, terms: string[], question: string) {
  const title = normalize(doc.name);
  const context = normalize(`${doc.category} ${doc.subCategory}`);
  let score = 0;
  terms.forEach((term) => {
    if (term.length <= 3) {
      const exactShort = new RegExp(`(^|\\s)${term}(\\s|$)`).test(title);
      if (exactShort) score += 8;
      return;
    }
    if (title.includes(term)) score += term.length > 5 ? 8 : 5;
    if (context.includes(term)) score += 3;
    const stem = term.slice(0, Math.max(4, term.length - 2));
    if (stem.length >= 4 && title.includes(stem)) score += 3;
  });
  if (/\.pdf$/i.test(doc.name)) score += 0.25;
  const code = doc.name.match(/^\d+(?:\.\d+[a-z]?|\.\d+)/)?.[0];
  const normalizedQuestion = normalize(question);
  const queryTokens = new Set(normalizedQuestion.split(/\s+/));
  const hasSignal = (signal: string) => signal.includes(" ") ? normalizedQuestion.includes(signal) : signal.length <= 3 ? queryTokens.has(signal) : queryTokens.has(signal) || [...queryTokens].some((token) => token.startsWith(signal));
  const preferredCodes: Array<[string[], string, number]> = [
    [["schwerpunktfach", "spf"], "210.10", 100],
    [["erganzungsfach", "ef"], "210.15", 100],
    [["bilingual", "zweisprachig"], "210.12", 110],
    [["ma"], "210.40", 100],
    [["facharbeit", "fa"], "220.40", 100],
    [["fachmaturaarbeit", "fma"], "220.45", 120],
    [["ki", "plagiat", "chatgpt", "kunstliche intelligenz"], "300.60", 160],
    [["it sicherheit", "ict sicherheit", "cyber", "passwort"], "600.10", 120],
    [["rauch", "zigarette"], "700.30", 100],
  ];
  preferredCodes.forEach(([signals, preferred, boost]) => {
    if (preferred === code && signals.some(hasSignal)) score += boost;
  });
  return score;
}

function buildAnswer(question: string, hits: Array<Doc & { score: number }>) {
  if (!question.trim()) return "Schildern Sie Ihre Situation möglichst konkret. Das Tool ordnet auch alltagssprachliche Begriffe den passenden Reglementen zu.";
  if (!hits.length || hits[0].score < 1) return "Zu dieser Formulierung wurde kein genügend klarer Reglementbezug gefunden. Ergänzen Sie bitte Thema, Bildungsgang und konkrete Situation.";
  const primary = hits[0];
  const code = primary.name.match(/^\d+(?:\.\d+[a-z]?|\.\d+)/)?.[0];
  const related = hits.slice(1, 3).map((h) => h.name.replace(/\.(pdf|docx|xlsx)$/i, "")).join(" sowie ");
  return `Ihre Frage fällt hauptsächlich in den Bereich „${primary.category}“${primary.subCategory !== "Allgemein" ? ` (${primary.subCategory})` : ""}. Massgeblich ist voraussichtlich ${code ? `Reglement ${code}` : "die gefundene Übersicht"}: „${primary.name.replace(/\.(pdf|docx|xlsx)$/i, "")}“. ${related ? `Ergänzend sollten ${related} berücksichtigt werden. ` : ""}Prüfen Sie für den verbindlichen Entscheid die unten verlinkten Originaldokumente; bei einem Einzelfall entscheidet die zuständige Stelle der KSA.`;
}

const categoryShort: Record<string, string> = {
  "Aufnahme und Uebertritt": "Aufnahme",
  "Noten und Leistungen": "Noten",
  "Absenzen und Dispense": "Absenzen",
  "Information Kommunikation und Konferenzen": "Kommunikation",
  "Schul- und Hausordnung": "Hausordnung",
  "Lehrpersonen und Schulleitung": "Personal",
  "Sekretariat und Verwaltung": "Verwaltung",
};

export default function Home() {
  const [question, setQuestion] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [activeCategory, setActiveCategory] = useState("Alle");
  const resultsRef = useRef<HTMLElement>(null);

  const categories = useMemo(() => ["Alle", ...Array.from(new Set(documents.map((d) => d.category)))], []);
  const hits = useMemo(() => {
    if (!submitted) return [];
    const terms = termsFor(submitted);
    return documents.map((doc) => ({ ...doc, score: scoreDoc(doc, terms, submitted) })).filter((d) => d.score >= 3).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 8);
  }, [submitted]);
  const catalog = activeCategory === "Alle" ? documents : documents.filter((d) => d.category === activeCategory);

  function ask(example?: string) {
    const value = example ?? question;
    setQuestion(value);
    setSubmitted(value.trim());
  }

  useEffect(() => {
    if (submitted) requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [submitted]);

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="KSA Infotool Startseite"><span className="brandMark">KSA</span><span>Infotool <b>Reglemente</b></span></a>
        <div className="status"><span className="statusDot" />89 Dokumente indexiert</div>
      </header>

      <section className="hero" id="top">
        <div className="eyebrow">Kantonsschule Ausserschwyz · Interne Rechtssammlung</div>
        <h1>Was möchten Sie<br /><em>wissen?</em></h1>
        <p className="intro">Schildern Sie Ihre Situation in eigenen Worten. Das Infotool erkennt verwandte Begriffe, findet die einschlägigen Reglemente und zeigt die Originalquellen.</p>
        <form className="askBox" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <label htmlFor="question">Ihre Frage</label>
          <textarea id="question" value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); ask(); } }} placeholder="z. B. Ich war drei Tage krank – wie muss ich die Absenz entschuldigen?" />
          <div className="askActions"><span><kbd>⌘</kbd> + <kbd>Enter</kbd> zum Suchen</span><button type="submit">Reglemente prüfen <span>→</span></button></div>
        </form>
        <div className="examples"><span>Beispiele</span>{["Darf ich das Schwerpunktfach wechseln?", "Wie werden Maturanoten berechnet?", "Welche Regeln gelten für KI bei Arbeiten?"].map((x) => <button key={x} onClick={() => ask(x)}>{x}</button>)}</div>
      </section>

      {submitted && <section className="results" ref={resultsRef} aria-live="polite">
        <div className="resultHeading"><span>Auswertung</span><strong>{hits.length} relevante Hinweise</strong></div>
        <article className="answerCard">
          <div className="answerIcon">✓</div><div><div className="answerLabel">Antwort auf Basis der Rechtssammlung</div><p>{buildAnswer(submitted, hits)}</p></div>
        </article>
        <div className="sourceGrid">
          {hits.slice(0, 6).map((doc, index) => <a className="sourceCard" href={doc.url} target="_blank" rel="noreferrer" key={doc.url}>
            <div className="sourceTop"><span className="rank">{String(index + 1).padStart(2, "0")}</span><span className="match">{Math.min(98, Math.round(55 + doc.score * 2))}% passend</span></div>
            <h3>{doc.name.replace(/\.(pdf|docx|xlsx)$/i, "")}</h3><p>{doc.category} · {doc.subCategory}</p><div className="openSource">Original öffnen <span>↗</span></div>
          </a>)}
        </div>
        <p className="disclaimer">Das Infotool bietet Orientierung. Verbindlich sind ausschliesslich die Originalreglemente und Entscheide der zuständigen KSA-Stellen.</p>
      </section>}

      <section className="catalog">
        <div className="catalogIntro"><div><span className="sectionNo">02</span><h2>Rechtssammlung<br />durchsuchen</h2></div><p>Alle auf Moodle hinterlegten Dokumente, geordnet nach der systematischen Rechtssammlung der KSA.</p></div>
        <div className="filters" role="group" aria-label="Themenfilter">{categories.map((cat) => <button className={activeCategory === cat ? "active" : ""} onClick={() => setActiveCategory(cat)} key={cat}>{cat === "Alle" ? "Alle 89" : categoryShort[cat] || cat}</button>)}</div>
        <div className="docList">{catalog.map((doc) => <a href={doc.url} target="_blank" rel="noreferrer" className="docRow" key={doc.url}><span className="docCode">{doc.name.match(/^\d+(?:\.\d+[a-z]?|\.\d+)/)?.[0] || "KSA"}</span><span className="docTitle">{doc.name.replace(/\.(pdf|docx|xlsx)$/i, "")}<small>{doc.category} · {doc.subCategory}</small></span><span className="docType">{doc.name.split(".").pop()?.toUpperCase()}</span><span className="docArrow">↗</span></a>)}</div>
      </section>

      <footer><span>KSA Infotool · Stand 5. August 2026</span><a href="https://moodle.ksasz.ch/mod/folder/view.php?id=526" target="_blank" rel="noreferrer">Quelle: Moodle KSA ↗</a></footer>
    </main>
  );
}
