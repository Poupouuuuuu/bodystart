/** Titre où un mot composé (« pré-workouts ») ne se coupe pas à son trait d'union en fin de ligne. */
export default function SansCoupure({ texte }: { texte: string }) {
  return texte.split(/(\S+-\S+)/).map((mot, i) =>
    i % 2 ? (
      <span key={i} className="whitespace-nowrap">
        {mot}
      </span>
    ) : (
      mot
    )
  )
}
