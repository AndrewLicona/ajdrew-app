INSERT INTO "Juego" ("id", "nombre", "slug", "descripcion", "image", "activo", "createdAt", "updatedAt")
VALUES
  (
    'catalog-ea-sports-fc', 'EA SPORTS FC Mobile', 'ea-sports-fc',
    'El juego de fútbol de EA para celular. Arma tu once en Ultimate Team, juega partidos contra otros jugadores y pon a prueba tu plantilla en eventos en vivo. En AJDREW, comparte tus formaciones favoritas y compara jugadores con la comunidad.',
    '/ea-sports-fc.webp', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  ),
  (
    'catalog-efootball', 'eFootball', 'efootball',
    'El juego de fútbol gratuito de Konami. Juega con clubes y selecciones en Equipo genuino o reúne futbolistas actuales y leyendas en Equipo ideal. En AJDREW, comparte tu once y discute cómo sacar partido a cada estilo de juego.',
    '/efootball.webp', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  )
ON CONFLICT DO NOTHING;

UPDATE "Juego"
SET "nombre" = 'EA SPORTS FC Mobile',
    "descripcion" = 'El juego de fútbol de EA para celular. Arma tu once en Ultimate Team, juega partidos contra otros jugadores y pon a prueba tu plantilla en eventos en vivo. En AJDREW, comparte tus formaciones favoritas y compara jugadores con la comunidad.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'catalog-ea-sports-fc'
  AND "slug" = 'ea-sports-fc'
  AND "nombre" = 'EA SPORTS FC'
  AND "descripcion" = 'Lleva a tu club desde el primer fichaje hasta la final en el modo Carrera, arma tu once en Ultimate Team o juega con tus amigos en Clubes. En AJDREW, compara jugadores y comparte qué formaciones te funcionan en la cancha.';
