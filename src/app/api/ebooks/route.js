import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const DATA_PATH = path.join(
  process.cwd(),
  "src",
  "app",
  "data",
  "ebooks_classificati.json",
);

export async function GET() {
  try {
    const content = await fs.readFile(DATA_PATH, "utf-8");
    return NextResponse.json(JSON.parse(content));
  } catch (error) {
    return NextResponse.json(
      { error: `Lettura fallita: ${String(error.message || error)}` },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Corpo della richiesta non valido (JSON atteso)." },
      { status: 400 },
    );
  }

  if (!Array.isArray(body)) {
    return NextResponse.json(
      { error: "Il corpo deve essere un array di libri." },
      { status: 400 },
    );
  }

  try {
    await fs.writeFile(
      DATA_PATH,
      `${JSON.stringify(body, null, 2)}\n`,
      "utf-8",
    );
    return NextResponse.json({ ok: true, count: body.length });
  } catch (error) {
    return NextResponse.json(
      {
        error: `Scrittura fallita: ${String(error.message || error)}. Su hosting serverless (es. Vercel) il filesystem non è scrivibile in modo permanente: usa "Esporta JSON" e sostituisci il file manualmente.`,
      },
      { status: 500 },
    );
  }
}
