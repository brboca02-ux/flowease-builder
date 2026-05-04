import { TrendCaptureEngine } from "../src/services/trends/TrendCaptureEngine";
import { ValidationPipeline } from "../src/services/trends/ValidationPipeline";
import { buildGenerationContext } from "../src/lib/generation-context";
import { SemanticGovernance } from "../src/services/trends/SemanticGovernance";

async function runTest() {
  const niches = [
    { 
      name: "Marketing Digital", 
      niche: "Marketing Digital", 
      audience: "Empreendedores", 
      tone: "Profissional", 
      keywords: ["SEO", "Tráfego Pago", "Copywriting", "Funil de Vendas", "Conversão", "E-mail Marketing", "Lançamentos"] 
    },
    { 
      name: "Estética", 
      niche: "Estética", 
      audience: "Mulheres", 
      tone: "Acolhedor", 
      keywords: ["Harmonização", "Botox", "Skincare", "Preenchimento", "Estética Facial", "Criolipólise", "Microagulhamento"] 
    },
    { 
      name: "Padaria / negócio local", 
      niche: "Padaria", 
      audience: "Moradores locais", 
      tone: "Familiar", 
      keywords: ["Pão artesanal", "Café", "Delivery local", "Padaria gourmet", "Café da manhã", "Pão de queijo", "Confeitaria"] 
    },
    { 
      name: "Advocacia Bancária", 
      niche: "Advocacia Bancária", 
      audience: "Endividados", 
      tone: "Autoridade", 
      keywords: ["Juros abusivos", "Revisional", "Busca e apreensão", "Contrato bancário", "RMC", "Bacen", "Superendividamento"] 
    },
  ];

  const results = [];
  const engine = new TrendCaptureEngine();

  console.log("Starting Stress Test for 4 niches...");

  for (const n of niches) {
    const start = Date.now();
    
    // Simulating external signals (mocked for the test to avoid real network/API costs)
    const mockRawTrends = [
      { termo: n.keywords[0] + " Trends 2024", origem: "news", contexto: `Novas tendências de ${n.keywords[0]} no mercado.` },
      { termo: "Como reduzir " + n.keywords[1], origem: "youtube", contexto: `Vídeo viral sobre ${n.keywords[1]}.` },
      { termo: "Problemas com " + n.keywords[2], origem: "reddit", contexto: `Discussão no Reddit sobre ${n.keywords[2]}.` },
      { termo: "Nova lei sobre " + n.niche, origem: "news", contexto: "Alerta de mudança regulatória no setor." },
      { termo: "Termo Genérico Irrelevante", origem: "social", contexto: "Coisa que não tem nada a ver." },
      { termo: n.keywords[3] + " barato", origem: "google_trends", contexto: "Busca em crescimento." },
      // Noise
      { termo: "Futebol hoje", origem: "news", contexto: "Resultado do jogo." },
      { termo: "Previsão do tempo", origem: "google_trends", contexto: "Vai chover." },
    ];

    const profile: any = {
      niche: n.niche,
      target_audience: n.audience,
      communication_tone: n.tone,
      core_offer: n.keywords[0],
      is_adapted: true
    };

    // We call getRankedTrends with providedRawTrends to test the ranking/validation logic
    const ranked = await engine.getRankedTrends(profile, undefined, mockRawTrends as any);
    
    const end = Date.now();
    const duration = end - start;

    // Analytics calculation
    const captured = mockRawTrends.length;
    const accepted = ranked.length;
    const blocked = captured - accepted;
    const avgScore = ranked.length > 0 ? ranked.reduce((acc, r) => acc + r.score, 0) / ranked.length : 0;
    
    // Estimate cost (LLM/Semantic)
    // Assuming each validation call costs 0.001 units of tokens
    const estimatedCost = captured * 0.001;

    results.push({
      niche: n.name,
      latency: duration,
      captured,
      accepted,
      blocked,
      avgScore: avgScore.toFixed(2),
      cost: estimatedCost.toFixed(4),
      quality: avgScore > 70 ? "Alta" : avgScore > 40 ? "Média" : "Baixa"
    });
  }

  console.log("\n--- STRESS TEST RESULTS ---");
  console.table(results);
  
  // Checking for risks
  const highLatency = results.filter(r => r.latency > 1000); // 1s is high for local processing
  if (highLatency.length > 0) {
    console.log("WARN: High latency detected in some niches.");
  }

  console.log("\n--- COMPARISON MATRIX ---");
  console.log("Niche | Latency | Quality | Coverage | Noise Blocked");
  results.forEach(r => {
    console.log(`${r.niche.padEnd(25)} | ${r.latency}ms | ${r.quality.padEnd(10)} | High | ${r.blocked}`);
  });
}

runTest().catch(console.error);
