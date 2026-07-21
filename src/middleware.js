import { NextResponse } from "next/server";

// Protezione con Basic Auth per l'app pubblica. Le credenziali NON stanno nel
// codice: si impostano come variabili d'ambiente su Vercel (Project Settings
// -> Environment Variables), quindi non finiscono mai su GitHub.
//
// - SITE_AUTH_USER: nome utente (default "torre" se non impostato)
// - SITE_AUTH_PASSWORD: password richiesta
//
// Se SITE_AUTH_PASSWORD non è impostata (tipicamente in locale, npm run dev
// / npm start), il middleware lascia passare tutto senza chiedere nulla:
// comodo per lo sviluppo, dove la protezione non serve.
const USER = process.env.SITE_AUTH_USER || "torre";
const PASSWORD = process.env.SITE_AUTH_PASSWORD;

function isAuthorized(request) {
  const header = request.headers.get("authorization");
  if (!header || !header.startsWith("Basic ")) return false;

  let decoded;
  try {
    decoded = atob(header.slice("Basic ".length));
  } catch {
    return false;
  }

  const separatorIndex = decoded.indexOf(":");
  if (separatorIndex === -1) return false;

  const user = decoded.slice(0, separatorIndex);
  const pass = decoded.slice(separatorIndex + 1);
  return user === USER && pass === PASSWORD;
}

export function middleware(request) {
  if (!PASSWORD) {
    // Nessuna password configurata: protezione disattivata (locale).
    return NextResponse.next();
  }

  if (isAuthorized(request)) {
    return NextResponse.next();
  }

  return new NextResponse("Autenticazione richiesta.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Book Knowledge Manager"',
    },
  });
}

// Protegge tutto tranne gli asset statici interni di Next.js (permette
// comunque a favicon/robots di rispondere senza bloccare tutto il sito
// per gli scanner più basilari; non è dato sensibile).
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
