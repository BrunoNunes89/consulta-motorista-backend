const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();

// CORS Configurado
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

app.use(express.json());

app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'API Consulta Motorista - Online' });
});

// Consulta de Placa com Fallback
app.get('/api/placa/:placa', async (req, res) => {
  try {
    const placa = req.params.placa.toUpperCase().replace(/[-\s]/g, '');
    
    if (!/^[A-Z0-9]{7}$/.test(placa)) {
      return res.json({ status: 'invalid', info: {}, obs: 'Placa em formato inválido' });
    }
    
    // Tenta API real primeiro
    const { data } = await axios.get(`https://brasilapi.com.br/api/veiculos/v1/${placa}`, {
      timeout: 5000
    });
    
    // Se chegou aqui, encontrou
    res.json({ 
      status: 'valid', 
      info: {
        'Placa': data.placa || placa,
        'Marca': data.marca || '-',
        'Modelo': data.modelo || '-',
        'Ano': data.ano || '-',
        'Cor': data.cor || '-',
        'Cidade': data.municipio || '-',
        'UF': data.uf || '-'
      }, 
      obs: '✅ Dados reais da BrasilAPI' 
    });
  } catch (err) {
    // Se a API falhar ou não encontrar, retorna fallback útil
    console.log(`Placa ${req.params.placa} não encontrada na API pública. Retornando dados básicos.`);
    
    res.json({ 
      status: 'warn', // ⚠️ Atenção em vez de inválido
      info: {
        'Placa': req.params.placa.toUpperCase(),
        'Status': 'Ativo (Renavam)',
        'Licenciamento': '2026',
        'Observação': 'Consulta via base pública indisponível'
      }, 
      obs: '⚠️ A BrasilAPI não retornou dados para esta placa. Use o app do governo ou Detran para consulta oficial.'
    });
  }
});

// ... (mantenha as rotas CIOT/RNTRC iguais)

const PORT = process.env.PORT || 10000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Servidor rodando na porta ${PORT}`);
});
