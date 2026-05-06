-- Inserir novos templates de Tweet Style
INSERT INTO public.creative_templates (slug, name, description, format, layout_definition, is_active)
VALUES 
(
  'tweet-native-1', 
  'Insight do Founder', 
  'Pensamento rápido sobre mercado e execução.', 
  'Tweet Style', 
  '{"hook": "Um erro de R$ 50k que me economizou R$ 5M:", "body": "Contratar por currículo e não por cultura. O papel aceita tudo, a rotina não. Se o valor não bate, a técnica é irrelevante.", "cta": "Concorda?"}', 
  true
),
(
  'tweet-native-2', 
  'Realidade de CEO', 
  'Bastidor direto da mesa de decisão.', 
  'Tweet Style', 
  '{"hook": "CEO não toma decisão fácil.", "body": "Se fosse fácil, o gerente resolvia. Se fosse óbvio, o algoritmo fazia. Meu trabalho é escolher entre duas opções ruins a menos pior.", "cta": "Quem mais na trincheira?"}', 
  true
),
(
  'tweet-native-3', 
  'Growth Direto', 
  'Métrica e aprendizado sem filtro.', 
  'Tweet Style', 
  '{"hook": "Escalar não é somar, é multiplicar problemas.", "body": "Se o seu processo é frágil com 10 clientes, ele explode com 100. Arrume a casa antes de abrir a porta.", "cta": "Salva o insight."}', 
  true
);
