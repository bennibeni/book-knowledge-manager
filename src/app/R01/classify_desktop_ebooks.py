from __future__ import annotations

import argparse
import csv
import json
import os
import re
import zipfile
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Iterator, TypeAlias

Row: TypeAlias = dict[str, str]
BookFile: TypeAlias = tuple[str, Path]

DESKTOP = Path.home() / "Desktop"
PROJECT_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = PROJECT_DIR / "output"
# Cartella dati condivisa: src/app/data/, usata da tutte le pagine
# (R01, R02, R03...) come unica fonte di verità per ebooks_classificati.json.
APP_DATA_DIR = Path(__file__).resolve().parent.parent / "data"

EBOOK_EXTENSIONS = {
    ".pdf",
    ".epub",
    ".mobi",
    ".azw",
    ".azw3",
    ".djvu",
    ".cbz",
    ".cbr",
    ".zip",
    ".rar",
}

BOOK_ROOT_PATTERNS = (re.compile(r"^LIBRI\b", re.I),)

SKIP_DIRS = {
    ".git",
    "node_modules",
    ".next",
    "dist",
    "build",
    "__pycache__",
}

RULES = {
    "Matematica / Algebra": [
        "algebra",
        "linear",
        "matrix",
        "matrice",
        "group theory",
        "groups",
        "gruppi",
        "ring",
        "field",
        "vector",
        "polynomial",
        "number theory",
        "teoria dei numeri",
        "lattice",
        "automorphic",
        "quaternion",
        "matematica",
        "mathematics",
        "math ",
        "mathematical",
        "numeri",
    ],
    "Matematica / Logica": [
        "logic",
        "logica",
        "godel",
        "goedel",
        "gödel",
        "turing",
        "proof",
        "dimostraz",
        "axiom",
        "assiom",
        "paradox",
        "paradoss",
    ],
    "Matematica / Combinatoria e Puzzle": [
        "puzzle",
        "maze",
        "mazes",
        "combinator",
        "permutation",
        "counting",
        "crossword",
        "riddle",
        "rompicapo",
        "enigma",
        "sudoku",
    ],
    "Matematica / Geometria e Topologia": [
        "geometry",
        "geometria",
        "topology",
        "topologia",
        "knot",
        "knots",
        "manifold",
        "curve",
        "curves",
        "surface",
        "surfaces",
        "fractal",
        "tartaruga",
        "achille",
    ],
    "Matematica / Reti e Grafi": [
        "network science",
        "network",
        "graph",
        "graphs",
        "grafi",
        "grafo",
        "complex networks",
        "reti",
    ],
    "Matematica / Probabilita e Statistica": [
        "il caso non esiste",
        "probab",
        "statist",
        "stochastic",
        "bayes",
        "random",
        "markov",
        "monte carlo",
        "regression",
        "sampling",
        "variance",
    ],
    "Fisica / Quantum": [
        "quantum",
        "quanti",
        "qubit",
        "entanglement",
        "heisenberg",
        "schrodinger",
        "schrödinger",
        "dirac",
        "feynman",
        "bell's theorem",
    ],
    "Fisica / Generale": [
        "molla e il cellulare",
        "dodici esperimenti che hanno cambiato il mondo",
        "physics",
        "fisica",
        "relativity",
        "relativit",
        "mechanics",
        "meccanica",
        "thermodynamics",
        "cosmology",
        "astronomy",
        "gravity",
        "caos",
        "chaos",
        "complessità",
        "complexity",
        "universo",
    ],
    "Informatica / AI e Machine Learning": [
        "mcp standard",
        "multi-agent system",
        "multi - agent system",
        "machine learning",
        "deep learning",
        "artificial intelligence",
        "neural",
        "transformer",
        "gpt",
        "llm",
        "language model",
        "language models",
        "reinforcement",
        "data science",
        "tensorflow",
        "pytorch",
        "ai agent",
        "ai agents",
        "ai-powered",
        "data analytics",
        "big data",
        "data scientist",
        "ai engineering",
    ],
    "Informatica / Cloud e Backend": [
        "cloud",
        "microservices",
        "microservice",
        "database",
        "databases",
        "backend",
        "architecture patterns",
        "browser extensions",
        "android",
        "application architecture",
    ],
    "Informatica / Programmazione": [
        "javascript",
        "python",
        "programming",
        "programmazione",
        "algorithm",
        "algorithms",
        "code",
        "coding",
        "software",
        "computer skills",
        "algoritmi",
        "programmatore",
        "programmer",
        "computer",
        "react",
        "web",
        "typescript",
        "node",
        "html",
        "css",
        "graphql",
    ],
    "Informatica / Evolutionary Computation": [
        "genetic programming",
        "evolutionary",
        "evolvable",
        "genetic algorithm",
        "genetic algorithms",
        "swarm",
        "evolutionary computation",
    ],
    "Biologia / Genetica": [
        "genetic code",
        "genes",
        "genome",
        "genetics",
        "biology",
        "bioinformatics",
        "dna",
        "rna",
        "cell",
        "cells",
        "malaria",
        "mendel",
        "biologia",
        "evoluzione",
        "evolution",
        "batteri",
        "bacteria",
        "piante",
        "botanico",
        "botany",
        "alieno",
        "extraterrestre",
    ],
    "Scienze / Chimica": [
        "chemistry",
        "chimica",
        "biochimica",
        "organic chemistry",
        "matter",
        "molecole",
        "molecule",
    ],
    "Neuroscienze / Mente e Coscienza": [
        "scatola magica",
        "brain",
        "cervello",
        "mente",
        "coscienza",
        "consciousness",
        "psychology",
        "psicologia",
        "dennett",
        "chalmers",
        "nagel",
        "hofstadter",
        "pipistrello",
        "etologia",
    ],
    "Musica": [
        "music",
        "musica",
        "blues",
        "jazz",
        "chord",
        "scale",
        "scales",
        "modal",
        "piano",
        "spartiti",
        "guitar",
        "melody",
    ],
    "Giochi": [
        "game",
        "games",
        "chess",
        "scacchi",
        "go ",
        "board game",
        "videogame",
    ],
    "Saggi / Divulgazione": [
        "history",
        "storia",
        "philosophy",
        "filosofia",
        "curiosit",
        "invenzioni",
        "visual",
        "problem solving",
        "idee",
        "problem",
        "problema",
        "visivamente",
        "giorni",
        "galateo contemporaneo",
        "i mondi di ieri",
        "invecchiando si impara",
        "mondi di ieri",
        "grancontessa",
        "matilde di",
        "sei mogli",
        "maria antonietta",
        "maria stuarda",
        "storie false",
        "tre colpi di genio",
        "eredita' di avorio",
        "eredità di avorio",
        "elogio del buio",
    ],
    "Societa / Politica e Attualita": [
        "politica",
        "politics",
        "suffragio",
        "universale",
        "crisi",
        "pasolini",
        "idroscalo",
        "inchieste",
        "opinioni",
        "society",
        "società",
        "democracy",
        "democrazia",
        "ddr",
        "robespierre",
        "dove va il mondo",
        "concordiagate",
        "concordia",
        "gheddafi",
        "anni di piombo",
        "brigate",
        "chi manovrava",
    ],
    "Medicina / Salute": [
        "margini di errore",
        "misura del virus",
        "medicina",
        "medicine",
        "health",
        "salute",
        "farmaco",
        "farmaci",
        "massaggi",
        "aghi",
        "pozioni",
        "malattia",
        "disease",
        "medical",
        "alzheimer",
        "lister",
        "bioelettricità",
        "bioelettricita",
        "non curare",
        "invenzione delle",
    ],
    "Criminologia / True Crime": [
        "criminologia",
        "criminalistica",
        "criminale",
        "crimini",
        "delitti",
        "delitto",
        "mystery",
        "true crime",
        "ucciso",
        "ragionevole dubbio",
        "stragi",
        "odio",
        "scheletri",
        "cluedo",
        "emanuela",
        "orlandi",
        "claps",
        "petrosino",
        "cadavere",
        "barile",
        "macello",
        "assassini",
        "sangue in vaticano",
        "sangue sull'altare",
        "serial crime",
        "mind hunter",
        "caso emanuela",
        "per elisa",
        "giallo",
        "città dei vivi",
        "citta dei vivi",
        "polvere",
    ],
    "Lingue": [
        "cinese",
        "chinese",
        "language",
        "lingua",
        "grammar",
        "grammatica",
        "manuale di sopravvivenza",
    ],
    "Religione": [
        "religion",
        "religione",
        "religions",
        "comparative religion",
        "buddhism",
        "christianity",
        "islam",
        "ebraismo",
        "chiesa",
        "vaticano",
        "papi",
        "papa",
        "cattol",
        "posizione della missionaria",
        "madre teresa",
    ],
    "Scienza / Divulgazione scientifica": [
        "le scienze -",
        "le scienze aprile",
        "le scienze settembre",
        "scienza",
        "science",
        "scientist",
        "scienziati",
        "color",
        "colour",
        "color space",
        "colour space",
        "color order",
        "vision",
        "perception",
        "meraviglia",
        "cercatori di meraviglia",
        "cosa accadrebbe",
        "what if",
        "non possiamo sapere",
        "spazio-tempo",
        "spacetime",
        "tempo",
        "spazio",
        "omega",
        "chaitin",
        "archimede",
        "lucio russo",
        "eva",
        "cat bohannon",
        "rivoluzione dimenticata",
        "riscrivere la vita",
        "rna",
    ],
    "Matematica / Ricreativa": [
        "indovinelli",
        "giochi matematici",
        "gardner",
        "smullyan",
        "kordemsky",
        "carnevale matematico",
        "bestiario matematico",
        "dracula, platone e darwin",
        "enigmi da altri mondi",
        "giro del mondo in 80 giochi",
    ],
    "Statistica / Causalita e Dati": [
        "categorical data",
        "causal inference",
        "causality",
        "casuality",
        "agresti",
        "judea pearl",
        "dati alla mano",
        "data analysis",
    ],
    "Fisica / Cosmologia e Termodinamica": [
        "gravità",
        "gravita",
        "buchi neri",
        "higgs",
        "boltzmann",
        "entropia",
        "termodinamica",
        "bosone",
        "big bang",
        "universi",
        "universo",
        "primi tre minuti",
        "principio antropico",
        "realtà nascosta",
        "realta nascosta",
        "cosmo",
    ],
    "Informatica / DevOps e Architetture": [
        "kubernetes",
        "container",
        "containers",
        "git ",
        "github",
        "copilot",
        "dependency injection",
        "design patterns",
        "common lisp",
        "lisp",
        "microservices",
        "database",
        "browser extensions",
    ],
    "Scacchi": [
        "kasparov",
        "bobby fischer",
        "finale di partita",
        "mossa del matto",
        "deep thinking",
    ],
    "Letteratura / Narrativa e Horror": [
        "horror",
        "lovecraft",
        "bierce",
        "gotico",
        "dracula",
        "frankenstein",
        "racconti",
        "favole",
        "romanzo",
        "fiction",
        "oltretomba",
        "fantasmi",
        "hex",
        "immemòriam",
        "immemoriam",
        "depentor",
        "letteratura",
        "la penitenza",
        "una stanza piena di gente",
        "dunwich edizioni",
    ],
    "Criminologia / Casi Italiani e Forensics": [
        "garlasco",
        "pacciani",
        "mostro di firenze",
        "via poma",
        "simonetta",
        "cronaca nera",
        "rosa e olindo",
        "vannini",
        "forensics",
        "digital forensics",
        "investigatori",
        "intelligence",
        "femminicidi",
        "pantani",
    ],
    "Politica / Storia Contemporanea": [
        "guido rossa",
        "colpo di stato",
        "repubblica italiana",
        "moro",
        "pena di morte",
        "cina",
        "hiroshima",
        "ddr",
        "robespierre",
        "lincoln",
        "terrorismo",
        "gladio",
    ],
    "Mitologia / Classici": [
        "mitologia",
        "mythology",
        "dei e gli eroi",
        "greci",
        "platone",
        "cartesio",
        "goethe",
        "anticristo",
    ],
    "Biografie / Memorie": [
        "memorie",
        "biografia",
        "vita e morte",
        "la vita",
        "apprendista stregone",
        "von neumann",
        "emmy noether",
        "hitch-22",
        "mandelbrot",
        "alba che aspettavamo",
    ],
    "Musica / Rock e Biografie": [
        "rock",
        "rockstar",
        "de andré",
        "de andre",
        "bowie",
        "king crimson",
        "violinista",
        "pianista",
    ],
    "Medicina / Corpo e Alimentazione": [
        "metabolismo",
        "dormi",
        "prostata",
        "alimentare",
        "corpo umano",
        "human body",
        "invecchiare",
        "fa bene o fa male",
    ],
    "Cucina / Alimentazione": [
        "cucina",
        "spezie",
        "tavola periodica",
    ],
    "Informatica / AI in Italiano": [
        "intelligenza artificiale",
        "artificiale for dummies",
        "artificiale in pratica",
        "algoritmo di babele",
    ],
    "Matematica / Teoria dei Numeri e Fondamenti": [
        "eisenstein",
        "ramsey",
        "fermat",
        "incompletezza",
        "alef",
        "dividere per zero",
        "teorema dell'ombrello",
        "equazioni",
        "poincare",
        "poincaré",
        "stoffa del matematico",
        "apologia di un matematico",
        "hardy",
        "lolli",
        "nash",
        "giochi non cooperativi",
    ],
    "Biologia / Evoluzione e Origini": [
        "darwin",
        "gene egoista",
        "caso e la necessità",
        "caso e la necessita",
        "più grande spettacolo",
        "piu grande spettacolo",
        "predatore alfa",
        "quammen",
        "cavalli-sforza",
        "genetica",
        "geni",
        "doppia elica",
        "odissea dei geni",
        "scimmia egoista",
        "chi siamo e come siamo arrivati",
        "naturalisti",
        "animali",
        "coccodrillo",
    ],
    "Filosofia / Religione e Ateismo": [
        "ateismo",
        "dio",
        "diavolo",
        "illusione di dio",
        "crocifisso",
        "immortali, morti e viventi",
        "coscienza",
        "ragioni per non credere",
        "diventare più grande di dio",
        "diventare piu grande di dio",
    ],
    "Saggi / Letteratura e Cultura": [
        "enzensberger",
        "artisti della sopravvivenza",
        "signor zera",
        "perdente radicale",
        "getto la maschera",
        "ho paura delle suore",
        "banditesse",
        "lucrezia borgia",
        "tevere brucia",
    ],
    "Fantascienza / Speculativa": [
        "meraviglie del possibile",
        "alieni",
        "qualcuno là fuori",
        "qualcuno la fuori",
        "galattica",
        "possibile",
    ],
    "Memoria / Cognizione": [
        "arte di ricordare",
        "ricordare tutto",
        "testa",
        "polpo",
        "altre menti",
        "creatività",
        "creativita",
    ],
    "Criminologia / Serial Killer": [
        "serial killer",
        "ossessione omicida",
        "volti del male",
        "bisogno di uccidere",
        "uomo nero",
        "sulla scena del crimine",
        "yara gambirasio",
        "emanuela orlandi",
        "sex crimes",
    ],
    "Informatica / Web Development": [
        "full stack",
        "next_js",
        "next.js",
        "vue_js",
        "vue.js",
        "composition api",
        "developer",
        "make money as a developer",
    ],
    "Informatica / Sicurezza": [
        "windows security",
        "security",
        "james forshaw",
        "fake news bible",
        "fake news",
    ],
    "Fisica / Divulgazione Moderna": [
        "tutto quanto",
        "quanto",
        "spooky action",
        "antimateria",
        "arrow of time",
        "anthropic principle",
        "teorie del tutto",
        "seven ideas that shook the universe",
        "un fisico in salotto",
        "fisico",
        "mach",
        "simmetria e realtà",
        "simmetria e realta",
    ],
    "Spiritualita / Oriente": [
        "i ching",
        "zen",
        "storie zen",
        "vita più calma",
        "vita piu calma",
    ],
    "Storia / Guerre e Terrorismo": [
        "world war ii",
        "nazi",
        "terrorism",
        "violence, intimidation",
        "un altro '68",
        "zoo",
        "etnica",
    ],
    "Biologia / Bioinformatica e Organismi Modello": [
        "drosophila",
        "bio-ontologies",
        "biostar",
        "protein architecture",
        "origins of life",
        "patterns in nature",
        "sorella scimmia",
        "fratello verme",
        "genetic systems",
    ],
    "Musica / Strumenti": [
        "tastiere",
        "keyboard",
        "kovarsky",
        "volammo davvero",
    ],
    "Scienza / Grandi Domande": [
        "big picture",
        "origins of life, meaning",
        "tutti i mondi possibili",
        "futuro per l'umanit",
        "se tutte le stelle",
        "fortunati eventi",
        "vol i di fantasia",
    ],
    "Teoria dell'informazione": [
        "information theory",
        "eroe oscuro dell'età dell'informazione",
        "eroe oscuro dell'eta dell'informazione",
        "shannon",
        "tutorial introduction",
    ],
    "Informatica / Database e Automazione": [
        "neo4j",
        "powershell",
        "front-end testing",
        "process automation",
        "orchestration",
        "integration",
        "learning neo4j",
        "graph database",
    ],
    "Matematica / Divulgazione e Infinito": [
        "avventura alla ricerca di noi stessi",
        "due teste del tiranno",
        "infinito",
        "pillole matematiche",
        "grande questo numero",
        "numbers, sequences and series",
        "finite differences",
        "difference",
        "abacus",
        "soroban",
        "japanese abacus",
        "teoria dei giochi",
        "dilemma del prigioniero",
        "regole del gioco",
        "simmetrie nascoste",
        "symmetry",
        "pattern recognition",
        "modelli geometrici",
        "geometric transformations",
        "geometrie senza limiti",
        "disordine perfetto",
        "equazione da un milione di dollari",
        "prime curios",
        "riemann",
        "finding moonshine",
        "moonshine",
        "pensare meglio",
    ],
    "Fisica / Materia e Luce": [
        "materia",
        "luce colore visione",
        "frigorifero di einstein",
        "secondo principio",
        "perché accade ciò che accade",
        "perche accade cio che accade",
        "ragione per cui",
        "qualcosa di nascosto",
        "minimo teorico",
        "susskind",
        "inquietanti azioni a distanza",
    ],
    "Neuroscienze / Oliver Sacks": [
        "oliver sacks",
        "sacks",
        "risvegli",
        "vedere voci",
        "gamba sola",
        "isola dei senza colore",
    ],
    "Societa / Identita e Cultura": [
        "gender identity",
        "non si può più dire niente",
        "non si puo piu dire niente",
        "ritualità del silenzio",
        "ritualita del silenzio",
        "made in korea",
        "k-pop",
        "mad in italy",
    ],
    "Sport": [
        "maradona",
        "sport",
        "pantani",
    ],
    "Guide / Viaggi e Cibo": [
        "ristoranti d'italia",
        "gambero rosso",
        "maiorca",
        "viaggio",
        "ristoranti",
    ],
    "Umorismo / Satira": [
        "maccio capatonda",
        "frassica",
        "sani gesualdi",
        "piero di essere piero",
    ],
    "Narrativa / Thriller e Mistero": [
        "murder, my dear watson",
        "strange houses",
        "strani disegni",
        "mattina d'inverno con cadavere",
        "nero come",
        "profiler",
        "max fox",
        "relazioni pericolose",
        "paese dei morti",
    ],
    "Criminologia / Camorra e Casi Italiani": [
        "melania rea",
        "olindo e rosa",
        "ombre di napoli",
        "camorra",
        "tracce criminali",
        "la verità",
        "la verita",
        "franzoni",
    ],
    "Scienze / Curiosita del quotidiano": [
        "storie straordinarie di oggetti ordinari",
        "forchetta",
        "oggetti ordinari",
        "bella e potente",
    ],
    "Medicina / Corpo e Sessualita": [
        "vagina obscura",
    ],
    "Religione / Ateismo": [
        "portable atheist",
        "nonbeliever",
    ],
    "AI / Futuro": [
        "vita 3",
        "macchine imparano",
        "essere umani nell’era",
        "essere umani nell'era",
    ],
    "Giochi / Cubo di Rubik": [
        "rubik",
    ],
    "Lingue / Inglese": [
        "everyday english",
    ],
    "Linguistica": [
        "configurations",
        "structure and interpretation",
        "di sciullo",
    ],
    "Scienza / Saggi Italiani": [
        "ci sono luoghi al mondo",
        "in un volo di storni",
        "mirabilis",
        "sull’eguaglianza",
        "sull'eguaglianza",
        "se fossi stato al vostro posto",
    ],
    "Cosmologia / Universo": [
        "just six numbers",
        "deep forces that shape the universe",
        "mondi senza fine",
    ],
    "Societa / Saggi e Politica": [
        "everything is obvious",
        "il prigioniero",
        "re in fuga",
        "eguaglianza di tutte le cose",
    ],
    "Biografie / Donne e Cultura": [
        "le rivali",
        "donne di talento",
    ],
    "Musica / Rock": [
        "led zeppelin",
        "physical graffiti",
    ],
    "Scienza / Evoluzione Divulgativa": [
        "parenti delle galline",
        "voli di fantasia",
        "richard dawkins",
    ],
    "Fisica / Sintropia": [
        "sintropia",
    ],
    "Memorie / Testimonianze": [
        "onda",
        "sonali deraniyagala",
    ],
    "Fix / Informatica": [
        "foundation models",
        "chatgpt",
        "claude ai",
        "algoritmo definitivo",
        "macchina che impara",
        "refactoring",
        "webpack",
        "accessible websites",
        "next js handbook",
        "next.js handbook",
        "graphrag",
        "learning - patterns",
    ],
    "Fix / Biologia": [
        "genetic design automation",
        "genetic engineering",
        "biotecnologie",
        "biotechnology",
        "uguali ma diversi",
    ],
    "Fix / Evoluzione": [
        "adattamenti meravigliosi",
        "coccinelle",
        "neanderthal",
        "cottura",
    ],
    "Fix / Fisica": [
        "capolavoro di einstein",
        "inflazione",
        "tensors made easy",
        "tensori",
        "particelle elementari",
        "giardino delle particelle",
        "quark",
        "ragnatela cosmica",
        "amedeo balbi",
        "ordine generato",
        "e=mc",
    ],
    "Fix / Scienze": [
        "gassss",
        "liquidi",
        "rocks and minerals",
        "invenzione della ruota",
        "natura geniale",
        "eppure non doveva affondare",
        "deviazioni perfettamente ragionevoli",
        "secolo finale",
    ],
    "Fix / Neuroscienze": [
        "neuroni a specchio",
        "coma",
        "sonno",
        "tononi",
        "massimini",
        "illusione della realtà",
        "illusione della realta",
    ],
    "Fix / Giochi": [
        "eterna sfida",
        "godena",
    ],
    "Fix / Societa": [
        "forme del desiderio",
        "tabù",
        "tabu",
        "roma",
        "tobagi",
    ],
    "Fix / Criminologia": [
        "mostri di ponticelli",
    ],
    "Fix / Religione": [
        "santi",
        "miracolo",
        "superstizione",
        "peccati",
        "penitenze",
    ],
    "Fix / Narrativa": [
        "castello nella nebbia",
        "gioco di andromeda",
        "cretino in sintesi",
        "caterina la magnifica",
    ],
    "Fix / Matematica": [
        "formula più bella",
        "formula piu bella",
        "prime number records",
        "infinitamente piccoli",
        "introducing infinity",
    ],
    "Fix / Filosofia": [
        "significato e necessità",
        "significato e necessita",
        "carnap",
    ],
    "Fix / Musica": [
        "genesis. dal prog al pop",
        "pianoforte",
    ],
    "Fix / Salute": [
        "microbiota",
    ],
    "Fix / Saggi": [
        "per ridere aggiungere acqua",
    ],
}

# Esclusioni mirate: se una di queste frasi compare nel testo, la categoria
# indicata NON viene assegnata anche se una parola chiave di RULES ha fatto
# match. Serve per i casi in cui una singola parola chiave e' troppo generica
# e collide con un significato completamente diverso.
#
# Esempio reale: la parola chiave "language" (categoria Lingue, pensata per
# libri di apprendimento lingue) matcha anche "Large Language Model" / "Language
# Model Applications", che sono libri di AI/Informatica e non c'entrano nulla
# con l'apprendimento delle lingue. Aggiungendo qui la frase "language model"
# la categoria Lingue viene vetata in quei casi specifici, senza dover togliere
# "language" dalla lista (che serve ancora per i libri di lingue veri).
NEGATIVE_RULES: dict[str, list[str]] = {
    "Lingue": [
        "language model",
        "language models",
    ],
}

AUTHOR_RULES = {
    # Matematica / ricreativa / divulgazione
    "Raymond Smullyan": "Matematica / Ricreativa",
    "Martin Gardner": "Matematica / Ricreativa",
    "Ian Stewart": "Matematica / Divulgazione e Infinito",
    "John H. Conway": "Matematica / Ricreativa",
    "John Conway": "Matematica / Ricreativa",
    "Clifford A. Pickover": "Matematica / Ricreativa",
    "Alex Bellos": "Matematica / Ricreativa",
    "Amir D. Aczel": "Matematica / Teoria dei Numeri e Fondamenti",
    "Piergiorgio Odifreddi": "Matematica / Logica",
    "Giorgio Israel": "Matematica / Divulgazione e Infinito",
    # Fisica
    "Richard Feynman": "Fisica / Generale",
    "Carlo Rovelli": "Fisica / Generale",
    "Brian Greene": "Fisica / Generale",
    "Leonard Susskind": "Fisica / Materia e Luce",
    "Stephen Hawking": "Fisica / Cosmologia e Termodinamica",
    "Sean Carroll": "Fisica / Cosmologia e Termodinamica",
    "Jim Al-Khalili": "Fisica / Generale",
    "Rolf G. Kuehni": "Scienza / Divulgazione scientifica",
    # Biologia / evoluzione
    "Richard Dawkins": "Biologia / Evoluzione e Origini",
    "Stephen Jay Gould": "Biologia / Evoluzione e Origini",
    "Sean B. Carroll": "Biologia / Evoluzione e Origini",
    "Matt Ridley": "Biologia / Evoluzione e Origini",
    "Luigi Luca Cavalli-Sforza": "Biologia / Evoluzione e Origini",
    "James D. Watson": "Biologia / Genetica",
    # Neuroscienze / mente
    "Oliver Sacks": "Neuroscienze",
    "Antonio Damasio": "Neuroscienze",
    "Vilayanur Ramachandran": "Neuroscienze",
    "Giulio Tononi": "Neuroscienze",
    "Stanislas Dehaene": "Neuroscienze",
    "Douglas Hofstadter": "Neuroscienze",
    "Daniel Dennett": "Neuroscienze",
    # Informatica / AI
    "Donald Knuth": "Informatica / Programmazione",
    "Andrew S. Tanenbaum": "Informatica / Programmazione",
    "Robert C. Martin": "Informatica / Programmazione",
    "Martin Fowler": "Informatica / Programmazione",
    "Judea Pearl": "Matematica / Probabilita e Statistica",
    "Stuart Russell": "AI",
    "Peter Norvig": "AI",
    "Yoshua Bengio": "AI",
    "Ian Goodfellow": "AI",
    # Filosofia / religione / ateismo
    "Richard Carrier": "Religione",
    "Christopher Hitchens": "Religione",
    "Daniel C. Dennett": "Filosofia",
    "Sam Harris": "Filosofia",
    "Bertrand Russell": "Filosofia",
    "Friedrich Nietzsche": "Filosofia",
    # Società / storia / saggi
    "Zygmunt Bauman": "Societa",
    "Yuval Noah Harari": "Societa",
    "Nassim Nicholas Taleb": "Societa",
    "Umberto Eco": "Saggi",
    "Luciano Canfora": "Storia",
    "Alessandro Barbero": "Storia",
    # Criminologia
    "Massimo Picozzi": "Criminologia",
    "Carlo Lucarelli": "Criminologia",
    "Franca Leosini": "Criminologia",
    # Musica
    "Mark Levine": "Musica",
    "Ted Gioia": "Musica",
    "Walter Everett": "Musica",
    # Aggiunti 2026-07-13 - risoluzione libri "Da verificare"
    "David Eagleman": "Neuroscienze / Mente e Coscienza",
    "Philip G. Zimbardo": "Neuroscienze / Mente e Coscienza",
    "Giuseppe Cruciani": "Societa / Politica e Attualita",
    "Peter Wohlleben": "Biologia / Evoluzione e Origini",
    "Telmo Pievani": "Biologia / Evoluzione e Origini",
    "Peter Burke": "Saggi / Divulgazione",
    "Riccardo Azzali": "Fisica / Divulgazione Moderna",
    "Gian Paolo Pelizzaro": "Criminologia / Casi Italiani e Forensics",
    "Dario Abate": "Criminologia / Casi Italiani e Forensics",
    "You-jeong Jeong": "Narrativa / Thriller e Mistero",
    "Murata Sayaka": "Letteratura / Narrativa e Horror",
    # Aggiunti 2026-07-14 - risoluzione 13 libri "Da verificare"
    "Aníbal Pavlov": "Neuroscienze",
    "Catherine Louboutin": "Storia",
    "Christian Sartirana": "Letteratura / Narrativa e Horror",
    "De Felici": "Biologia / Bioinformatica e Organismi Modello",
    "Fabio Procacciante": "Biologia / Evoluzione e Origini",
    "Lisa Feldman Barrett": "Neuroscienze",
    "Michael Easter": "Saggi",
    "Robert M Sapolsky": "Neuroscienze",
    "Silvana Condemi": "Biologia / Evoluzione e Origini",
    "Stephen J Gould": "Biologia / Evoluzione e Origini",
    "Tattersall": "Biologia / Evoluzione e Origini",
    # Aggiunti 2026-07-18 - risoluzione 4 libri "Da verificare"
    "Luca Ricolfi": "Societa / Politica e Attualita",
    "Paola Mastrocola": "Narrativa",
    "Jean Larcher": "Saggi",
    # Aggiunti 2026-07-20 - risoluzione 5 libri "Da verificare"
    "Michele Mari": "Letteratura / Narrativa e Horror",
    "Jason Rekulak": "Letteratura / Narrativa e Horror",
    "Paolo Biondani": "Criminologia / Casi Italiani e Forensics",
    "Marcus Du Sautoy": "Matematica / Divulgazione e Infinito",
    "Valerio Marra": "Narrativa",
    # Aggiunti 2026-07-20 (b) - risoluzione 2 libri "Da verificare"
    "Mario Livio": "Scienza / Grandi Domande",
    "Apostolos Doxiadis": "Narrativa",
}
SECONDARY_CATEGORY_RENAMES = {
    "Fix / Informatica": "Informatica / Programmazione",
    "Fix / Biologia": "Biologia / Genetica",
    "Fix / Evoluzione": "Biologia / Evoluzione e Origini",
    "Fix / Fisica": "Fisica / Generale",
    "Fix / Scienze": "Scienza / Divulgazione scientifica",
    "Fix / Neuroscienze": "Neuroscienze",
    "Fix / Giochi": "Giochi",
    "Fix / Societa": "Societa",
    "Fix / Criminologia": "Criminologia",
    "Fix / Religione": "Religione",
    "Fix / Narrativa": "Narrativa",
    "Fix / Matematica": "Matematica / Teoria dei Numeri e Fondamenti",
    "Fix / Filosofia": "Filosofia",
    "Fix / Musica": "Musica",
    "Fix / Salute": "Salute",
    "Fix / Saggi": "Saggi / Divulgazione",
    "Informatica / AI e Machine Learning": "AI",
    "Informatica / AI in Italiano": "AI",
    "Lingue / Inglese": "Lingue",
    "Linguistica": "Lingue",
    "Medicina / Corpo": "Salute",
    "Medicina / Corpo e Alimentazione": "Salute",
    "Medicina / Corpo e Sessualita": "Salute",
    "Medicina / Salute": "Salute",
    "Neuroscienze / Mente e Coscienza": "Neuroscienze",
    "Neuroscienze / Oliver Sacks": "Neuroscienze",
    "Saggi / Divulgazione": "Saggi",
    "Saggi / Letteratura e Cultura": "Saggi",
    "Societa / Identita e Cultura": "Societa",
    "Societa / Politica e Attualita": "Societa",
    "AI / Futuro": "AI",
    "Cosmologia / Universo": "Cosmologia",
    "Cucina / Alimentazione": "Cucina",
    "Fantascienza / Speculativa": "Fantascienza",
    "Filosofia / Religione e Ateismo": "Filosofia",
    "Guide / Viaggi e Cibo": "Guide",
    "Memoria / Cognizione": "Neuroscienze",
    "Memorie / Testimonianze": "Memorie",
    "Mitologia / Classici": "Mitologia",
    "Narrativa / Thriller e Mistero": "Narrativa",
    "Religione / Ateismo": "Religione",
    "Societa / Saggi e Politica": "Societa",
    "Spiritualita": "Religione",
    "Spiritualita / Oriente": "Religione",
    "Politica / Storia Contemporanea": "Storia",
    "Statistica": "Matematica / Probabilita e Statistica",
    "Statistica / Causalita e Dati": "Matematica / Probabilita e Statistica",
    "Storia / Guerre e Terrorismo": "Storia",
    "Teoria dell'informazione": "Informatica / Programmazione",
    "Umorismo / Satira": "Umorismo",
    "Biografie / Donne e Cultura": "Saggi",
    "Cosmologia": "Fisica / Cosmologia e Termodinamica",
    "Biografie / Memorie": "Memorie",
    "Cucina": "Guide",
    "Giochi / Cubo di Rubik": "Giochi",
    "Fisica / Sintropia": "Fisica / Generale",
    "Memoria": "Neuroscienze",
    "Sport": "Societa",
}

MACRO_CATEGORY_MAP = {
    "AI": "AI",
    "Biologia / Bioinformatica e Organismi Modello": "Biologia",
    "Biologia / Evoluzione e Origini": "Biologia",
    "Biologia / Genetica": "Biologia",
    "Criminologia": "Criminologia",
    "Fantascienza": "Narrativa",
    "Filosofia": "Religione e Filosofia",
    "Fisica / Cosmologia e Termodinamica": "Fisica",
    "Fisica / Divulgazione Moderna": "Fisica",
    "Fisica / Generale": "Fisica",
    "Fisica / Materia e Luce": "Fisica",
    "Fisica / Quantum": "Fisica",
    "Giochi": "Giochi",
    "Guide": "Guide",
    "Informatica / Cloud e Backend": "Informatica",
    "Informatica / Database e Automazione": "Informatica",
    "Informatica / DevOps e Architetture": "Informatica",
    "Informatica / Evolutionary Computation": "Informatica",
    "Informatica / Programmazione": "Informatica",
    "Informatica / Sicurezza": "Informatica",
    "Informatica / Web Development": "Informatica",
    "Letteratura / Narrativa e Horror": "Narrativa",
    "Lingue": "Lingue",
    "Matematica / Algebra": "Matematica",
    "Matematica / Combinatoria e Puzzle": "Matematica",
    "Matematica / Divulgazione e Infinito": "Matematica",
    "Matematica / Geometria e Topologia": "Matematica",
    "Matematica / Logica": "Matematica",
    "Matematica / Probabilita e Statistica": "Matematica",
    "Matematica / Reti e Grafi": "Matematica",
    "Matematica / Ricreativa": "Matematica",
    "Matematica / Teoria dei Numeri e Fondamenti": "Matematica",
    "Memorie": "Memorie e Biografie",
    "Mitologia": "Religione e Filosofia",
    "Musica": "Musica",
    "Musica / Rock": "Musica",
    "Musica / Rock e Biografie": "Musica",
    "Musica / Strumenti": "Musica",
    "Narrativa": "Narrativa",
    "Neuroscienze": "Scienze",
    "Religione": "Religione e Filosofia",
    "Saggi": "Saggi",
    "Salute": "Medicina e Salute",
    "Scacchi": "Giochi",
    "Scienza / Divulgazione scientifica": "Scienze",
    "Scienza / Evoluzione Divulgativa": "Scienze",
    "Scienza / Grandi Domande": "Scienze",
    "Scienza / Saggi Italiani": "Scienze",
    "Scienze / Chimica": "Scienze",
    "Scienze / Curiosita del quotidiano": "Scienze",
    "Societa": "Societa e Storia",
    "Storia": "Societa e Storia",
    "Umorismo": "Narrativa",
}

MACRO_PRIORITY = [
    "AI",
    "Biologia",
    "Neuroscienze",
    "Medicina e Salute",
    "Criminologia",
    "Informatica",
    "Matematica",
    "Fisica",
    "Musica",
    "Giochi",
    "Lingue",
    "Narrativa",
    "Religione e Filosofia",
    "Societa e Storia",
    "Memorie e Biografie",
    "Guide",
    "Saggi",
    "Scienze",
]

LANGUAGE_HINTS = {
    "Italiano": [
        " il ",
        " lo ",
        " la ",
        " gli ",
        " delle ",
        " della ",
        " dei ",
        "degli",
        " del ",
        " nel ",
        " nella ",
        " nello ",
        " sull",
        " dall",
        " all",
        "che",
        "per",
        "con",
        "una",
        "uno",
        "storia",
        "teoria",
        "lezioni",
        "curiosità",
        "matematica",
        "musica",
        "fisica",
        "guida",
        "manuale",
        "introduzione",
        "problema",
        "problemi",
        "giorni",
        "universo",
        "intelligenza artificiale",
        "algoritmi",
        "italian edition",
        "scienziato",
        "antico",
        "criminologia",
        "criminalistica",
        "enigmi",
        "gatto",
        "giochi",
        "paradossi",
        "infinito",
        "incredibile",
        "apprendista",
        "meccanica",
        "caos",
        "metodi matematici",
        "via veneto",
        "storie",
        "sangue",
        "realtà",
        "realta",
        "sviluppare",
        "applicazioni",
        "qualcosa",
        "nascosto",
        "morte",
        "tevere",
        "simmetria",
        "mondadori",
        "einaudi",
        "bompiani",
        "rizzoli",
        "adelphi",
        "bollati boringhieri",
        "hoepli",
        "apogeo",
        "feltrinelli",
        "il mulino",
        "laterza",
        "cortina",
        "saggiatore",
        "piemme",
        "garzanti",
        "longanesi",
        "de agostini",
        "curci",
    ],
    "Inglese": [
        " the ",
        " and ",
        " of ",
        " with ",
        "introduction",
        "computing",
        "programming",
        "theory",
        "practice",
        "guide",
        "handbook",
        "applications",
        "applied",
        "beginner",
        "beginners",
        "course",
        "learning",
        "analysis",
        "algorithms",
        "data structures",
        "computer",
        "science",
        "mathematics",
        "physics",
        "biology",
        "chord",
        "progressions",
        "graphs",
        "geometric",
        "transformations",
        "foundations",
        "essential",
        "concrete mathematics",
        "moonshine",
        "introducing infinity",
        "probabilistic perspective",
        "matrix algebra",
        "knowledge representation",
        "machine learning",
        "genetics",
        "gender identity",
        "pronouns",
        "neo4j",
        "copilot",
        "chess",
        "pattern recognition",
        "patterns in nature",
        "quantum",
        "statistics",
        "stochastic",
        "typescript",
        "web performance",
        "optimization",
        "combinatorial",
        "combinatorics",
        "complexity",
        "lattice",
        "markov",
        "mathematical",
        "matrix groups",
        "bioinformatics",
        "tensors",
        "non-euclidean",
        "scientific mystery",
        "oreilly",
        "o'reilly",
        "manning",
        "packt",
        "springer",
        "cambridge",
        "oxford",
        "mit press",
        "no starch",
        "wiley",
        "pearson",
        "princeton",
        "world scientific",
        "crc press",
        "taylor & francis",
        "elsevier",
        "apress",
        "hal leonard",
        "music",
        "musical",
        "musical spaces",
        "probability",
        "philosophy",
        "spiritual journey",
        "reflections",
        "analytic",
        "deduction",
        "natural deduction",
        "religious consciousness",
        "study of",
    ],
}

LANGUAGE_CODE_MAP = {
    "it": "Italiano",
    "ita": "Italiano",
    "it-it": "Italiano",
    "italian": "Italiano",
    "italiano": "Italiano",
    "en": "Inglese",
    "eng": "Inglese",
    "en-us": "Inglese",
    "en-gb": "Inglese",
    "english": "Inglese",
    "inglese": "Inglese",
}

LANGUAGE_TITLE_OVERRIDES = {
    "Italiano": [
        "storie di numeri",
        "modelli matematici in biologia",
        "armonia",
        "canzoniere 4_0 accordi e spartiti",
        "canzoniere 4 0 accordi e spartiti",
        "canzoniere, 197 accordi e spartiti",
        "ita musica spartiti",
    ],
    "Inglese": [
        "the genetic code",
        "aha solutions",
        "configurations _ essays",
        "configurations essays",
        "continued fractions",
        "biological network analysis",
        "genomes 4",
        "cellular automata",
        "homage to a pied puzzler",
        "how to solve every sudoku",
        "on numbers and games",
        "permutation puzzles",
        "surreal numbers",
        "24 jazz preludes",
        "eight concert studies",
        "op 40",
        "children's songs",
        "electronic keyboards",
        "emerson, lake palmer",
        "jazz keyboard harmony",
        "pink floyd piano",
        "popular piano solos",
        "scales for jazz improvisation",
        "tarkus",
        "trilogy [complete score]",
        "ramanujan_ twelve lectures",
        "ramanujan twelve lectures",
        "the prime number conspiracy",
        "blindfold opening visualization",
        "database tuning",
        "epistemology_ 50 puzzles",
        "epistemology 50 puzzles",
        "impossible folding puzzles",
        "great lateral thinking puzzles",
        "how to cheat at chess",
        "improve your lateral thinking",
        "pattern discovery in biomolecular data",
        "pentominoes",
        "exploring musical spaces",
        "music and probability",
        "what is music",
        "a spiritual journey",
        "analytic natural deduction",
        "religious consciousness",
    ],
}


def is_book_root(path: Path) -> bool:
    return any(pattern.search(path.name) for pattern in BOOK_ROOT_PATTERNS)


def iter_book_files(target: Path | None = None) -> Iterator[BookFile]:
    if target is not None:
        # L'utente ha indicato esplicitamente la sottocartella: la si
        # analizza sempre, senza richiedere che il nome inizi per "LIBRI".
        roots = [target]
    else:
        roots = [
            root
            for root in DESKTOP.iterdir()
            if root.is_dir() and is_book_root(root)
        ]

    for root in roots:
        if not root.is_dir():
            continue
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for filename in filenames:
                path = Path(dirpath) / filename
                if path.suffix.lower() in EBOOK_EXTENSIONS:
                    yield root.name, path


KNOWN_PUBLISHERS = {
    "O'Reilly Media": ["o'reilly", "oreilly"],
    "Manning": ["manning"],
    "Packt": ["packt"],
    "Springer": ["springer"],
    "MIT Press": ["mit press", "the mit press"],
    "Dover Publications": ["dover"],
    "Cambridge University Press": ["cambridge university press"],
    "Oxford University Press": ["oxford university press"],
    "World Scientific": ["world scientific"],
    "Wiley": ["wiley", "john wiley"],
    "CRC Press": ["crc press"],
    "Taylor & Francis": ["taylor & francis"],
    "Apress": ["apress"],
    "No Starch Press": ["no starch"],
    "Pearson": ["pearson"],
    "Princeton University Press": ["princeton"],
    "Apogeo": ["apogeo"],
    "Hoepli": ["hoepli"],
    "Bollati Boringhieri": ["bollati boringhieri"],
    "Il Mulino": ["il mulino"],
    "Laterza": ["laterza"],
    "Adelphi": ["adelphi"],
    "Einaudi": ["einaudi"],
    "Feltrinelli": ["feltrinelli"],
    "Mondadori": ["mondadori"],
    "Rizzoli": ["rizzoli"],
    "Bompiani": ["bompiani"],
    "Garzanti": ["garzanti"],
    "Longanesi": ["longanesi"],
    "Raffaello Cortina": ["cortina", "raffaello cortina"],
    "Il Saggiatore": ["il saggiatore"],
    "Newton Compton": ["newton compton"],
}

KNOWN_SERIES = [
    "Very Short Introductions",
    "For Dummies",
    "MIT Press Essential Knowledge",
    "Dover Books on Mathematics",
    "Graduate Texts in Mathematics",
    "Undergraduate Texts in Mathematics",
    "Problem Books in Mathematics",
    "Lecture Notes in Computer Science",
    "Lecture Notes in Physics",
    "Universitext",
    "Texts in Applied Mathematics",
    "Theoretical Computer Science",
]


def compact_text(value: str) -> str:
    value = value.lower().replace("_", " ")
    value = re.sub(r"[^a-z0-9àèéìòùç'&.+ -]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def extract_publisher(text: str) -> str:
    haystack = compact_text(text)
    for publisher, aliases in KNOWN_PUBLISHERS.items():
        if any(alias in haystack for alias in aliases):
            return publisher
    return ""


def extract_series(text: str) -> str:
    haystack = compact_text(text)
    for series in KNOWN_SERIES:
        if compact_text(series) in haystack:
            return series
    return ""


def normalize_spaces(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def remove_archive_noise(value: str) -> str:
    value = re.sub(r"\s*--?\s*Anna.?s? Archive\s*$", "", value, flags=re.I)
    value = re.sub(r"\s*\((?:z-library|1lib|z-lib).*?\)\s*", " ", value, flags=re.I)
    value = re.sub(r"\bAnna.?s? Archive\b", " ", value, flags=re.I)
    value = re.sub(r"\b(?:z-library|z-lib|1lib)\b", " ", value, flags=re.I)
    value = re.sub(r"\b[a-f0-9]{24,}\b", " ", value, flags=re.I)
    return normalize_spaces(value)


def clean_display_title(value: str) -> str:
    value = remove_archive_noise(value)
    value = value.replace("_", " ")
    value = value.replace("–", "-").replace("—", "-")
    value = re.sub(r"\s+([,.;:!?])", r"\1", value)
    value = re.sub(r"\s*-\s*", " - ", value)
    value = re.sub(r"\s+", " ", value)
    return value.strip(" -_")


def clean_display_author(value: str) -> str:
    value = remove_archive_noise(value)
    value = value.replace("_", " ")
    value = re.sub(r"\[(.*?)\]", r"\1", value)
    value = re.sub(r"\b(?:author|auth|editor|ed)\.?\b", " ", value, flags=re.I)
    value = re.sub(r"\betc\.?\b", "", value, flags=re.I)
    value = re.sub(r"\s+", " ", value)
    value = re.sub(r"\s*;\s*", "; ", value)
    value = re.sub(r"\s*,\s*", ", ", value)
    return value.strip(" -_.,;")


def normalize_isbn(value: str) -> str:
    raw = re.sub(r"[^0-9Xx]", "", value).upper()
    if len(raw) == 10 and valid_isbn10(raw):
        return raw
    if len(raw) == 13 and valid_isbn13(raw):
        return raw
    return ""


def valid_isbn10(value: str) -> bool:
    if not re.fullmatch(r"[0-9]{9}[0-9X]", value):
        return False
    total = 0
    for index, char in enumerate(value, start=1):
        digit = 10 if char == "X" else int(char)
        total += index * digit
    return total % 11 == 0


def valid_isbn13(value: str) -> bool:
    if not re.fullmatch(r"[0-9]{13}", value):
        return False
    total = sum(
        (1 if index % 2 == 0 else 3) * int(char)
        for index, char in enumerate(value[:12])
    )
    check = (10 - (total % 10)) % 10
    return check == int(value[-1])


def normalize_year(value: str) -> str:
    match = re.search(r"\b(1[4-9]\d{2}|20\d{2})\b", value or "")
    if not match:
        return ""
    year = int(match.group(1))
    current_year = date.today().year
    return str(year) if 1400 <= year <= current_year else ""


def normalize_language_value(value: str) -> str:
    allowed = {"Italiano", "Inglese", "Francese", "Tedesco", "Spagnolo"}
    if value in allowed:
        return value
    return "Sconosciuta"


def clean_piece(value: str) -> str:
    value = re.sub(r"\s+", " ", value).strip(" -_")
    value = re.sub(r"\s*\((z-library|1lib|z-lib).*?\)\s*", "", value, flags=re.I)
    value = re.sub(r"\s*--?\s*Anna.?s? Archive\s*$", "", value, flags=re.I)
    return value.strip()


def parse_name(path: Path) -> tuple[str, str, str, str, str, str, str, str, str, str]:
    stem = clean_piece(path.stem)
    parts = [
        clean_piece(part) for part in re.split(r"\s+--\s+", stem) if clean_piece(part)
    ]

    title_original = parts[0] if parts else stem
    author_original = ""
    year_original = ""
    isbn_original = ""

    if len(parts) > 1:
        author_original = parts[1]
    else:
        parenthetical_author = re.search(r"\(([^()]{3,120})\)\s*$", title_original)
        if parenthetical_author:
            author_original = clean_piece(parenthetical_author.group(1))
            title_original = clean_piece(title_original[: parenthetical_author.start()])

    full = " -- ".join(parts) if parts else stem
    year_match = re.search(r"\b(1[4-9]\d{2}|20\d{2})\b", full)
    if year_match:
        year_original = year_match.group(0)

    isbn_match = re.search(r"isbn(?:13)?\s*([\dXx-]{10,20})", full, re.I)
    if isbn_match:
        isbn_original = isbn_match.group(1).replace("-", "")

    title = clean_display_title(title_original)
    author = clean_display_author(author_original)
    year = normalize_year(year_original)
    isbn = normalize_isbn(isbn_original)
    publisher = extract_publisher(full)
    series = extract_series(full)

    return (
        title,
        author,
        year,
        isbn,
        publisher,
        series,
        title_original,
        author_original,
        year_original,
        isbn_original,
    )


def normalize_category(category: str) -> str:
    seen: set[str] = set()
    normalized = category

    while normalized in SECONDARY_CATEGORY_RENAMES and normalized not in seen:
        seen.add(normalized)
        normalized = SECONDARY_CATEGORY_RENAMES[normalized]

    if normalized.startswith("Criminologia /"):
        normalized = "Criminologia"

    return normalized


def keyword_matches(haystack: str, keyword: str) -> bool:
    needle = keyword.lower()
    if re.fullmatch(r"[a-z0-9]+", needle) and len(needle) <= 5:
        return (
            re.search(rf"(?<![a-z0-9]){re.escape(needle)}(?![a-z0-9])", haystack)
            is not None
        )
    return needle in haystack


def normalize_author_for_match(value: str) -> str:
    value = value.lower()
    value = re.sub(r"[_.,;:]+", " ", value)
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def classify(title: str, author: str = "", extra: str = "") -> list[str]:
    matches: set[str] = set()

    # 1) Prima controlla l'autore: è spesso il segnale più forte.
    # Confronto per insieme di parole (non substring): i nomi file di Anna's
    # Archive sono quasi sempre "Cognome, Nome" mentre AUTHOR_RULES usa
    # "Nome Cognome" — un controllo substring fallirebbe con l'ordine
    # invertito (es. "Mastrocola, Paola" non contiene "paola mastrocola").
    author_tokens = set(normalize_author_for_match(author).split())
    for known_author, category in AUTHOR_RULES.items():
        known_tokens = set(normalize_author_for_match(known_author).split())
        if known_tokens and known_tokens <= author_tokens:
            matches.add(normalize_category(category))

    # 2) Poi controlla titolo, nome file, cartella e altri indizi testuali.
    haystack = f" {title} {extra} ".lower()
    haystack = re.sub(r"[_]+", " ", haystack)
    haystack = re.sub(r"\s+", " ", haystack)

    for category, keywords in RULES.items():
        if any(keyword_matches(haystack, keyword) for keyword in keywords):
            matches.add(normalize_category(category))

    # 3) Applica le esclusioni mirate: rimuove una categoria se nel testo
    # compare una frase che la veta esplicitamente (es. "language model"
    # veta "Lingue", vedi commento su NEGATIVE_RULES).
    for category, negative_keywords in NEGATIVE_RULES.items():
        normalized_category = normalize_category(category)
        if normalized_category in matches and any(
            keyword_matches(haystack, keyword) for keyword in negative_keywords
        ):
            matches.discard(normalized_category)

    return sorted(matches) or ["Da verificare"]


def macro_categories(categories: list[str]) -> list[str]:
    macros = {MACRO_CATEGORY_MAP.get(category) or category for category in categories}

    return sorted(
        macros,
        key=lambda item: (
            MACRO_PRIORITY.index(item) if item in MACRO_PRIORITY else 999,
            item,
        ),
    )


def principal_macro(macros: list[str]) -> str:
    return macros[0] if macros else "Da verificare"


def language_from_epub_metadata(path: Path) -> str:
    if path.suffix.lower() != ".epub":
        return ""
    try:
        with zipfile.ZipFile(path) as archive:
            opf_names = [
                name for name in archive.namelist() if name.lower().endswith(".opf")
            ]
            for name in opf_names:
                text = archive.read(name).decode("utf-8", "replace")
                for value in re.findall(
                    r"<dc:language[^>]*>(.*?)</dc:language>", text, flags=re.I | re.S
                ):
                    code = re.sub(r"\s+", " ", value).strip().lower()
                    if code in LANGUAGE_CODE_MAP:
                        return LANGUAGE_CODE_MAP[code]
                    primary = code.split("-")[0]
                    if primary in LANGUAGE_CODE_MAP:
                        return LANGUAGE_CODE_MAP[primary]
    except (OSError, zipfile.BadZipFile, KeyError):
        return ""
    return ""


def guess_language(path: Path, title: str = "", author: str = "") -> str:
    metadata_language = language_from_epub_metadata(path)
    if metadata_language:
        return metadata_language

    text = f"{path.name} {title} {author}"
    haystack = f" {re.sub(r'[_]+', ' ', text.lower())} "
    haystack = re.sub(r"\s+", " ", haystack)
    for language, patterns in LANGUAGE_TITLE_OVERRIDES.items():
        if any(pattern in haystack for pattern in patterns):
            return language

    scores = {
        language: sum(1 for hint in hints if hint.lower() in haystack)
        for language, hints in LANGUAGE_HINTS.items()
    }
    best, score = max(scores.items(), key=lambda item: item[1])
    ordered = sorted(scores.values(), reverse=True)
    if score and (len(ordered) == 1 or score > ordered[1]):
        return best
    return "Da verificare"


def normalized_key(title: str, author: str) -> str:
    value = f"{title} {author}".lower()
    value = re.sub(r"[^a-z0-9]+", " ", value)
    value = re.sub(r"\b(anna s archive|z library|1lib|z lib)\b", " ", value)
    return re.sub(r"\s+", " ", value).strip()


GENERIC_AUTHOR_TOKENS = {
    "",
    "aa",
    "vv",
    "aavv",
    "sconosciuto",
    "sconosciuta",
    "anonimo",
    "anonima",
    "anonymous",
    "unknown",
    "various",
    "vari",
    "autori",
    "autore",
    "editor",
    "editors",
    "cura",
    "et",
    "al",
    "team",
    "staff",
    "collettivo",
    "redazione",
    "traduzione",
    "traduttore",
    "n",
    "d",
}


def author_surname(author: str) -> str:
    """Cognome dell'autore, per raggruppare varianti come 'A. Zee' e
    'Anthony Zee' (entrambi diventano 'zee').

    Gestisce esplicitamente il formato "Cognome, Nome" (tipico dei nomi
    file di Anna's Archive, es. "Feynman, Richard"): senza questo
    controllo, prendere sempre l'ultima parola della stringa intera
    restituirebbe il NOME proprio ("richard") invece del cognome, unendo
    nello stesso bucket autori completamente diversi che si chiamano
    entrambi Richard, David, ecc.

    Restituisce stringa vuota (esclusa dal raggruppamento) per cognomi
    troppo corti (<=2 lettere, spesso iniziali isolate o artefatti di
    parsing come una parentesi rimasta isolata) o genericamente
    "spazzatura" (AA.VV., Anonimo, autore mancante...): senza questo
    filtro, centinaia di libri con autore mancante o collettivo finiscono
    tutti nello stesso bucket, e il confronto a coppie tra titoli dentro
    un bucket enorme genera moltissimi falsi duplicati per puro caso.
    """
    lowered = author.lower()
    if "," in lowered:
        # "Cognome, Nome": il cognome è il segmento prima della prima
        # virgola (di solito una sola parola), non l'ultima della stringa.
        before_comma = lowered.split(",", 1)[0]
        cleaned = re.sub(r"[.;:()]", " ", before_comma)
    else:
        cleaned = re.sub(r"[.,;:()]", " ", lowered)
    parts = [p for p in cleaned.split() if p]
    surname = parts[-1] if parts else ""
    if len(surname) <= 2 or surname in GENERIC_AUTHOR_TOKENS:
        return ""
    return surname


def normalized_title_loose(title: str) -> str:
    """Normalizzazione permissiva del titolo, per confronti di prefisso.

    A differenza di normalized_key, qui NON si include l'autore: serve a
    confrontare titoli che potrebbero essere versioni tronche/estese l'uno
    dell'altro (es. 'Gravità' vs 'Gravità: trattazione leggera di un
    soggetto pesante' — stesso libro, sottotitolo presente solo in una
    delle due copie scaricate).
    """
    value = title.lower()
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def shared_prefix_length(text_a: str, text_b: str) -> int:
    limit = min(len(text_a), len(text_b))
    index = 0
    while index < limit and text_a[index] == text_b[index]:
        index += 1
    return index


def sizes_match(size_a: str, size_b: str, tolerance: float = 0.02) -> bool:
    try:
        value_a = float(size_a)
        value_b = float(size_b)
    except (TypeError, ValueError):
        return False
    if value_a <= 0 or value_b <= 0:
        return False
    return abs(value_a - value_b) <= max(value_a, value_b) * tolerance


SEQUEL_MARKER_PATTERN = re.compile(
    r"\b("
    r"sequel|seguito|continued|continua"
    r"|parte\s*(2|ii|due|seconda)|part\s*(2|ii|two)"
    r"|vol(ume)?\s*(2|ii|due)"
    r"|2nd\s*edition|seconda\s*edizione"
    r"|anni\s*dopo|years\s*later|anni\s*after"
    r"|anniversary|annotat[ao]|commentat[ao]|edizione\s*critica"
    r")\b"
)


def has_sequel_marker(extra_text: str) -> bool:
    """True se il testo contiene una parola che segnala un'opera successiva
    o un'edizione sostanzialmente diversa (sequel, edizione commentata/
    critica a distanza di anni...), non solo un titolo più completo.

    Esempio reale: "La doppia elica" e "La doppia elica: Trent'anni dopo"
    non sono la stessa copia — la seconda è un'edizione commentata/critica
    con curatori aggiuntivi (Vitale, Magrini Attardo), pubblicata 30 anni
    dopo l'originale di Watson.
    """
    return bool(SEQUEL_MARKER_PATTERN.search(extra_text))


def titles_look_related(
    title_a: str,
    title_b: str,
    size_a: str = "",
    size_b: str = "",
    strong_prefix_len: int = 10,
    weak_prefix_len: int = 5,
) -> bool:
    """True se un titolo sembra un'edizione/variante dell'altro.

    Due livelli di fiducia, per evitare falsi positivi su titoli brevi e
    generici (es. 'Storia', 'Fisica') che altrimenti farebbero scattare il
    duplicato tra libri completamente diversi con lo stesso cognome autore:
    - prefisso condiviso lungo (>= strong_prefix_len): basta da solo,
      è abbastanza specifico da non essere una coincidenza;
    - prefisso condiviso corto (>= weak_prefix_len): serve la conferma di
      una dimensione file quasi identica (stesso file fisico, non solo
      stesso inizio di titolo).

    Eccezione: se la parte di titolo eccedente il prefisso condiviso
    contiene una parola come "sequel", "seguito", "parte 2"... il titolo
    più lungo è quasi certamente un'opera SEGUENTE distinta (es. "The
    Practically Cheating Statistics Handbook" e la sua "...The Sequel!"),
    non solo una versione più completa dello stesso titolo: in tal caso
    non si considerano correlati, a prescindere dalla lunghezza del
    prefisso condiviso.
    """
    if not title_a or not title_b:
        return False

    shorter_len = min(len(title_a), len(title_b))
    prefix_len = shared_prefix_length(title_a, title_b)
    if prefix_len < shorter_len:
        return False  # non è un vero prefisso, solo caratteri iniziali in comune

    longer_title = title_b if len(title_b) > len(title_a) else title_a
    extra_text = longer_title[prefix_len:]
    if has_sequel_marker(extra_text):
        return False

    if prefix_len >= strong_prefix_len:
        return True
    return prefix_len >= weak_prefix_len and sizes_match(size_a, size_b)


def find_fuzzy_duplicate_indexes(rows: list[Row]) -> set[int]:
    """Trova possibili duplicati tra libri con lo stesso cognome autore e
    titoli in relazione di prefisso (es. edizione con/senza sottotitolo,
    nome autore abbreviato in una copia e per esteso nell'altra).

    Il raggruppamento per cognome autore è ciò che rende sicuro il
    confronto sui titoli: senza di esso, titoli brevi in comune tra libri
    diversi (di autori diversi) darebbero troppi falsi positivi.
    """
    surname_groups: dict[str, list[int]] = {}
    for index, row in enumerate(rows):
        surname = author_surname(row["autore"])
        if not surname:
            continue
        surname_groups.setdefault(surname, []).append(index)

    duplicate_indexes: set[int] = set()
    for indexes in surname_groups.values():
        if len(indexes) < 2:
            continue
        loose_titles = [normalized_title_loose(rows[i]["titolo"]) for i in indexes]
        for a in range(len(indexes)):
            for b in range(a + 1, len(indexes)):
                related = titles_look_related(
                    loose_titles[a],
                    loose_titles[b],
                    rows[indexes[a]].get("dimensione_mb", ""),
                    rows[indexes[b]].get("dimensione_mb", ""),
                )
                if related:
                    duplicate_indexes.add(indexes[a])
                    duplicate_indexes.add(indexes[b])

    return duplicate_indexes


def safe_size(path: Path) -> int | None:
    try:
        return path.stat().st_size
    except OSError:
        try:
            return os.stat("\\\\?\\" + str(path), follow_symlinks=False).st_size
        except OSError:
            return None


def assign_deterministic_ids(rows: list[Row]) -> None:
    for index, row in enumerate(rows, start=1):
        row["id"] = f"B{index:06d}"


def json_ready_row(row: Row, fields: list[str]) -> dict[str, object]:
    item: dict[str, object] = {field: row.get(field, "") for field in fields}
    item["macro_categoria"] = [
        macro for macro in row.get("macro_categoria", "").split(", ") if macro
    ]
    item["categorie"] = [
        category for category in row.get("categorie", "").split(", ") if category
    ]
    return item


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Classifica gli ebook presenti sul Desktop.",
    )
    parser.add_argument(
        "subdir",
        nargs="?",
        default=None,
        help=(
            "Sottocartella da analizzare: nome relativo a ~/Desktop "
            "(es. 'LIBRI INFORMATICA') oppure percorso assoluto. "
            "Se omesso, riscansiona da zero tutte le cartelle di ~/Desktop "
            "il cui nome inizia per 'LIBRI'. Se indicato, l'aggiornamento è "
            "incrementale: solo i libri di quella cartella vengono "
            "rianalizzati, il resto della libreria già in "
            "ebooks_classificati.json resta invariato (ID e preferiti "
            "compresi)."
        ),
    )
    return parser.parse_args()


def resolve_target(subdir: str | None) -> Path | None:
    if subdir is None:
        return None
    candidate = Path(subdir).expanduser()
    if not candidate.is_absolute():
        candidate = DESKTOP / candidate
    candidate = candidate.resolve()
    if not candidate.is_dir():
        raise SystemExit(f"Cartella non trovata: {candidate}")
    return candidate


def load_existing_app_rows() -> list[Row]:
    """Carica il JSON già presente in APP_DATA_DIR (se esiste) e lo
    riconverte nel formato interno (stringhe separate da ', ' invece di
    array), così può essere unito ai nuovi dati scansionati."""
    path = APP_DATA_DIR / "ebooks_classificati.json"
    if not path.exists():
        return []
    with path.open(encoding="utf-8") as handle:
        data = json.load(handle)

    rows: list[Row] = []
    for item in data:
        row: Row = dict(item)
        for list_field in ("macro_categoria", "categorie"):
            value = row.get(list_field, "")
            row[list_field] = ", ".join(value) if isinstance(value, list) else str(value)
        rows.append(row)
    return rows


def path_is_under(path_str: str, base: Path) -> bool:
    if not path_str:
        return False
    try:
        candidate = Path(path_str).resolve()
    except OSError:
        return False
    try:
        candidate.relative_to(base)
        return True
    except ValueError:
        return False


def main() -> None:
    args = parse_args()
    target = resolve_target(args.subdir)
    OUT_DIR.mkdir(exist_ok=True)

    incremental = target is not None
    existing_rows = load_existing_app_rows() if incremental else []

    scanned_rows: list[Row] = []
    for root, path in iter_book_files(target):
        (
            title,
            author,
            year,
            isbn,
            publisher,
            series,
            title_original,
            author_original,
            year_original,
            isbn_original,
        ) = parse_name(path)
        try:
            rel_parent = str(path.parent.relative_to(DESKTOP))
        except ValueError:
            # Il target indicato dall'utente è fuori da ~/Desktop
            # (es. percorso assoluto su un altro disco/cartella).
            rel_parent = str(path.parent)
        categories = classify(
            title,
            author,
            f"{root} {path.name}",
        )
        macros = macro_categories(categories)
        size = safe_size(path)
        language_original = guess_language(path, title, author)
        scanned_rows.append(
            {
                "cartella_principale": root,
                "sottocartella": rel_parent,
                "macro_principale": principal_macro(macros),
                "macro_categoria": ", ".join(macros),
                "titolo": title,
                "autore": author,
                "anno": year,
                "isbn": isbn,
                "formato": path.suffix.lower().lstrip(".").upper(),
                "dimensione_mb": f"{size / 1024 / 1024:.2f}"
                if size is not None
                else "",
                "lingua": normalize_language_value(language_original),
                "lingua_originale": language_original,
                "categorie": ", ".join(categories),
                "editore": publisher,
                "serie": series,
                "data_importazione": date.today().isoformat(),
                "preferito": "0",
                "note": "",
                "titolo_originale": title_original,
                "autore_originale": author_original,
                "anno_originale": year_original,
                "isbn_originale": isbn_original,
                "stato": "Da verificare"
                if categories == ["Da verificare"]
                else "Classificato",
                "percorso": str(path),
            }
        )

    if incremental:
        # Modalità aggiornamento incrementale: si tolgono dal JSON
        # esistente solo i libri che stavano dentro la cartella target
        # (per percorso file), e si aggiungono i libri appena scansionati
        # in quella cartella. Tutto il resto della libreria non viene
        # ritoccato. Gli ID vengono riusati per i file già noti (stesso
        # percorso), assegnati ex-novo solo per i file davvero nuovi, così
        # i preferiti salvati nel browser (che si basano sull'ID) restano
        # validi.
        target_resolved = target.resolve()
        kept_rows = [
            row
            for row in existing_rows
            if not path_is_under(row.get("percorso", ""), target_resolved)
        ]
        existing_id_by_path = {
            row["percorso"]: row["id"]
            for row in existing_rows
            if row.get("percorso") and row.get("id")
        }
        used_ids = {
            int(row["id"][1:])
            for row in existing_rows
            if row.get("id", "").startswith("B") and row["id"][1:].isdigit()
        }
        next_id = (max(used_ids) + 1) if used_ids else 1

        for row in scanned_rows:
            reused_id = existing_id_by_path.get(row["percorso"])
            if reused_id:
                row["id"] = reused_id
            else:
                row["id"] = f"B{next_id:06d}"
                next_id += 1

        rows = kept_rows + scanned_rows
        rows.sort(
            key=lambda row: (
                row["macro_principale"],
                row["categorie"],
                row["autore"].lower(),
                row["titolo"].lower(),
                row["percorso"].lower(),
            )
        )
    else:
        rows = scanned_rows
        rows.sort(
            key=lambda row: (
                row["macro_principale"],
                row["categorie"],
                row["autore"].lower(),
                row["titolo"].lower(),
                row["percorso"].lower(),
            )
        )
        assign_deterministic_ids(rows)

    exact_key_counts = Counter(normalized_key(row["titolo"], row["autore"]) for row in rows)
    fuzzy_duplicate_indexes = find_fuzzy_duplicate_indexes(rows)
    for index, row in enumerate(rows):
        is_exact_duplicate = (
            exact_key_counts[normalized_key(row["titolo"], row["autore"])] > 1
        )
        is_fuzzy_duplicate = index in fuzzy_duplicate_indexes
        row["possibile_duplicato"] = "SI" if (is_exact_duplicate or is_fuzzy_duplicate) else ""

    csv_path = OUT_DIR / "ebooks_classificati.csv"
    fields = [
        "id",
        "cartella_principale",
        "sottocartella",
        "macro_principale",
        "macro_categoria",
        "titolo",
        "autore",
        "anno",
        "isbn",
        "formato",
        "dimensione_mb",
        "lingua",
        "lingua_originale",
        "categorie",
        "editore",
        "serie",
        "data_importazione",
        "preferito",
        "note",
        "titolo_originale",
        "autore_originale",
        "anno_originale",
        "isbn_originale",
        "stato",
        "possibile_duplicato",
        "percorso",
    ]
    with csv_path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, delimiter=";")
        writer.writeheader()
        writer.writerows(rows)

    json_path = OUT_DIR / "ebooks_classificati.json"
    json_rows = [json_ready_row(row, fields) for row in rows]
    with json_path.open("w", encoding="utf-8") as handle:
        json.dump(json_rows, handle, ensure_ascii=False, indent=2)
        handle.write("\n")

    # Copia diretta nella cartella dati condivisa (src/app/data/), così
    # tutte le pagine (R01, R02, R03...) la trovano subito senza passaggi
    # manuali.
    APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
    app_json_path = APP_DATA_DIR / "ebooks_classificati.json"
    if app_json_path != json_path:
        with app_json_path.open("w", encoding="utf-8") as handle:
            json.dump(json_rows, handle, ensure_ascii=False, indent=2)
            handle.write("\n")

    def motivo_verifica(row: Row) -> str:
        motivi = []
        if row["stato"] == "Da verificare":
            motivi.append("Non classificato")
        if row["possibile_duplicato"]:
            motivi.append("Possibile duplicato")
        return " + ".join(motivi)

    review_rows = [
        {"motivo_verifica": motivo_verifica(row), **row}
        for row in rows
        if row["stato"] == "Da verificare" or row["possibile_duplicato"]
    ]

    review_path = OUT_DIR / "ebooks_da_verificare.csv"
    review_fields = ["motivo_verifica", *fields]
    with review_path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=review_fields, delimiter=";")
        writer.writeheader()
        writer.writerows(review_rows)

    summary_path = OUT_DIR / "riepilogo_ebooks.txt"
    by_root = Counter(row["cartella_principale"] for row in rows)
    by_format = Counter(row["formato"] for row in rows)
    by_language = Counter(row["lingua"] for row in rows)
    by_category: Counter[str] = Counter()
    by_macro: Counter[str] = Counter()
    by_principal_macro = Counter(row["macro_principale"] for row in rows)
    for row in rows:
        for category in row["categorie"].split(", "):
            by_category[category] += 1
        for macro in row["macro_categoria"].split(", "):
            if macro:
                by_macro[macro] += 1

    duplicate_count = sum(1 for row in rows if row["possibile_duplicato"])
    review_count = sum(1 for row in rows if row["stato"] == "Da verificare")

    with summary_path.open("w", encoding="utf-8") as handle:
        handle.write(f"Totale file indicizzati: {len(rows)}\n")
        handle.write(f"Da verificare: {review_count}\n")
        handle.write(f"Possibili duplicati: {duplicate_count}\n\n")
        handle.write("Per cartella principale:\n")
        for name, count in by_root.most_common():
            handle.write(f"- {name}: {count}\n")
        handle.write("\nPer formato:\n")
        for name, count in by_format.most_common():
            handle.write(f"- {name}: {count}\n")
        handle.write("\nPer lingua:\n")
        for name, count in by_language.most_common():
            handle.write(f"- {name}: {count}\n")
        handle.write("\nPer categoria:\n")
        for name, count in by_category.most_common():
            handle.write(f"- {name}: {count}\n")
        handle.write("\nPer macro-categoria:\n")
        for name, count in by_macro.most_common():
            handle.write(f"- {name}: {count}\n")
        handle.write("\nPer macro principale:\n")
        for name, count in by_principal_macro.most_common():
            handle.write(f"- {name}: {count}\n")

    print(csv_path)
    print(json_path)
    if app_json_path != json_path:
        print(app_json_path)
    print(review_path)
    print(summary_path)


if __name__ == "__main__":
    main()
