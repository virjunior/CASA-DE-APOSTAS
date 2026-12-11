// Nomes fictícios para o seed. Lugares inventados de propósito: nada aqui deve ser lido como clube, atleta ou
// cavalo real. Os dados reais entram pelos providers (fase 10).

export const FOOTBALL_A = [
  "Atlético Serra Alta",
  "União Vale Dourado",
  "EC Porto Brisa",
  "Ferroviário Trilho Novo",
  "Operário Pedra Fina",
  "SE Lagoa Clara",
  "Grêmio Cerro Velho",
  "CA Maré Alta",
  "Sport Aurora do Sul",
  "Associação Ventania",
  "Estrela do Planalto",
  "Real Arraial",
  "Independente da Colina",
  "Náutico Enseada",
  "Comercial Rio Manso",
  "América do Cascalho",
  "Tupã das Águas",
  "Mineral EC",
  "Juventude Ipê Roxo",
  "Guarani do Sertão Verde",
] as const;

export const FOOTBALL_B = [
  "Atlético Monte Claro",
  "União Pinheiral",
  "EC Fonte Seca",
  "Operário Vila Ferro",
  "Ferroviário Estação Sul",
  "Grêmio Canavial",
  "SE Rio Fundo",
  "CA Morro Azul",
  "Sport Areia Fina",
  "Associação Ponta Norte",
  "Estrela do Litoral",
  "Real Cajueiro",
  "Independente das Dunas",
  "Náutico Ribeira",
  "Comercial Serra do Mar",
  "América do Vale",
  "Tupã do Cerrado",
  "Bandeirante do Oeste",
  "Juventude Jatobá",
  "Guarani da Fronteira",
] as const;

export const FOOTBALL_FOREIGN: { name: string; country: string }[] = [
  { name: "Club Atlético Río Hondo", country: "AR" },
  { name: "Deportivo Altamira", country: "CO" },
  { name: "Club Social Pampa", country: "UY" },
  { name: "Unión Cordillera", country: "CL" },
  { name: "Sportivo Guaraní del Este", country: "PY" },
  { name: "Club Mariscal Andino", country: "PE" },
  { name: "Deportivo Laguna Verde", country: "EC" },
  { name: "Club Atlético Puerto Viejo", country: "AR" },
];

export const BASKETBALL = [
  "Titãs de Serra Alta",
  "Falcões do Porto",
  "Cometas do Planalto",
  "Raios de Lagoa Clara",
  "Lobos do Cerrado",
  "Tubarões da Enseada",
  "Corsários do Litoral",
  "Gaviões de Pedra Fina",
  "Furacões do Sul",
  "Bisões de Monte Claro",
  "Panteras da Colina",
  "Condores do Vale",
] as const;

export const VOLLEYBALL = [
  "Vôlei Serra Alta",
  "Maré Alta Vôlei",
  "Planalto Vôlei Clube",
  "Vôlei Ventania",
  "Lagoa Clara Vôlei",
  "Ipê Roxo Vôlei",
  "Vôlei Porto Brisa",
  "Rio Manso Vôlei",
  "Vôlei Aurora",
  "Colina Vôlei Clube",
] as const;

export const ESPORTS = [
  "Lobos Neon",
  "Kraken Tático",
  "Fênix Zero",
  "Sinal Verde",
  "Órbita Sete",
  "Matilha Digital",
  "Cobalto",
  "Vértice Gaming",
] as const;

export const FIRST_NAMES = [
  "Ana",
  "Bruno",
  "Caio",
  "Daniela",
  "Eduardo",
  "Fernanda",
  "Gabriel",
  "Helena",
  "Igor",
  "Júlia",
  "Kaique",
  "Larissa",
  "Marcos",
  "Natália",
  "Otávio",
  "Paula",
  "Rafael",
  "Sofia",
  "Tiago",
  "Valéria",
  "Wagner",
  "Yasmin",
  "André",
  "Beatriz",
  "Cauã",
  "Diego",
  "Elisa",
  "Felipe",
  "Giovana",
  "Heitor",
  "Isadora",
  "João",
  "Lívia",
  "Mateus",
  "Nicole",
  "Pedro",
  "Renata",
  "Samuel",
  "Taís",
  "Vinícius",
] as const;

export const LAST_NAMES = [
  "Albuquerque",
  "Bastos",
  "Cardoso",
  "Damasceno",
  "Esteves",
  "Falcão",
  "Guimarães",
  "Hollanda",
  "Junqueira",
  "Lacerda",
  "Macedo",
  "Nogueira",
  "Oliveira",
  "Prates",
  "Quintela",
  "Rezende",
  "Sampaio",
  "Teixeira",
  "Uchoa",
  "Valadares",
  "Xavier",
  "Zanetti",
  "Amaral",
  "Brandão",
  "Coutinho",
  "Drummond",
  "Figueira",
  "Garcez",
  "Leme",
  "Moura",
  "Paranhos",
  "Rangel",
  "Siqueira",
  "Toledo",
] as const;

/** Partes para montar nomes de cavalos: "Vento" + "do Norte" = "Vento do Norte". */
export const HORSE_FIRST = [
  "Vento",
  "Brisa",
  "Trovão",
  "Relâmpago",
  "Estrela",
  "Cometa",
  "Faísca",
  "Luar",
  "Aurora",
  "Garoa",
  "Tufão",
  "Orvalho",
  "Sereno",
  "Ventania",
  "Neblina",
  "Rajada",
  "Centelha",
  "Galope",
  "Poeira",
  "Eclipse",
] as const;

export const HORSE_SECOND = [
  "do Norte",
  "de Março",
  "Dourado",
  "Prateado",
  "Selvagem",
  "da Serra",
  "do Sul",
  "Veloz",
  "Sereno",
  "de Outono",
  "da Manhã",
  "Brilhante",
  "do Vale",
  "Noturno",
  "de Fogo",
  "do Campo",
  "Ligeiro",
  "Real",
] as const;

export const RACECOURSES = [
  { slug: "hipodromo-vale-dourado", name: "Hipódromo do Vale Dourado" },
  { slug: "hipodromo-porto-brisa", name: "Hipódromo Porto Brisa" },
] as const;

/** Sigla de 3 letras a partir do nome ("Atlético Serra Alta" → "ASA"). */
export function shortCode(name: string): string {
  const skip = new Set(["de", "do", "da", "das", "dos", "del", "EC", "CA", "SE", "Club", "Clube"]);
  const words = name.split(" ").filter((w) => !skip.has(w));
  const letters =
    words.length >= 3
      ? words.slice(0, 3).map((w) => w[0])
      : words.length === 2
        ? [words[0]![0], words[1]![0], words[1]![1]]
        : [...words[0]!.slice(0, 3)];
  return letters.join("").toUpperCase();
}
