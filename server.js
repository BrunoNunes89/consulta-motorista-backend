const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();

// 🔹 CORS CONFIGURADO CORRETAMENTE (permite file:// e qualquer origem)
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
  
  // Responde imediatamente a preflight requests
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use(express.json());

// 🔹 Rota de saúde (para testar se está online)
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'API Consulta Motorista - Online' });
});

// 🔹 Consulta de Placa (BrasilAPI)
app.get('/api/placa/:placa', async (req, res) => {
  try {
    const placa = req.params.placa.toUpperCase().replace(/[-\s]/g, '');
    
    // Validação básica de formato
    if (!/^[A-Z0-9]{7}$/.test(placa)) {
      return res.status(400).json({ status: 'invalid', info: {}, obs: 'Placa em formato inválido' });
    }
    
    const { data } = await axios.get(`https://brasilapi.com.br/api/veiculos/v1/${placa}`, {
      timeout: 8000
    });
    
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
      obs: 'Fonte: BrasilAPI (dados públicos)' 
    });
  } catch (err) {
    console.error('Erro placa:', err.message);
    // BrasilAPI retorna 404 quando não encontra
    if (err.response?.status === 404) {
      res.json({ status: 'invalid', info: {}, obs: 'Placa não encontrada na base pública' });
    } else {
      res.status(500).json({ status: 'error', info: {}, obs: 'Erro ao consultar: ' + err.message });
    }
  }
});

// 🔹 Consulta CIOT/RNTRC (ANTT)
app.post('/api/antt', async (req, res) => {
  const { tipo, codigo } = req.body;
  
  try {
    // Validação básica
    if (!codigo || codigo.length < 8) {
      return res.json({ status: 'invalid', info: {}, obs: 'Código muito curto' });
    }
    
    const url = 'https://consultapublica.antt.gov.br/Site/ConsultaCIOT.aspx';
    
    // Tenta buscar a página
    const page = await axios.get(url, { 
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 10000
    });
    
    const $ = cheerio.load(page.data);
    const viewState = $('#__VIEWSTATE').val();
    const viewStateGen = $('#__VIEWSTATEGENERATOR').val();
    
    if (!viewState) {
      throw new Error('Não foi possível carregar tokens da página ANTT');
    }
    
    const payload = new URLSearchParams({
      '__VIEWSTATE': viewState,
      '__VIEWSTATEGENERATOR': viewStateGen,
      '__EVENTVALIDATION': $('#__EVENTVALIDATION').val() || '',
      'txtNumero': codigo,
      'btnConsultar.x': '10',
      'btnConsultar.y': '10'
    });

    const resp = await axios.post(url, payload, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      },
      timeout: 15000
    });

    const $r = cheerio.load(resp.data);
    const tabela = $r('#dgResultado');
    
    if (tabela.length === 0) {
      return res.json({ status: 'invalid', info: {}, obs: 'Registro não encontrado na ANTT' });
    }

    const linhas = $r('#dgResultado tr');
    let info = {};
    
    if (linhas.length > 1) {
      const cells = $r(linhas[1]).find('td');
      if (tipo === 'ciot') {
        info = {
          'CIOT': cells.eq(0).text().trim() || codigo,
          'Valor': cells.eq(1).text().trim() || '-',
          'Embarcador': cells.eq(2).text().trim() || '-',
          'Destino': cells.eq(3).text().trim() || '-'
        };
      } else {
        info = {
          'RNTRC': cells.eq(0).text().trim() || codigo,
          'Razão Social': cells.eq(1).text().trim() || '-',
          'Situação': cells.eq(2).text().trim() || '-'
        };
      }
    }

    res.json({ status: 'valid', info, obs: 'Dados extraídos da consulta pública ANTT' });
  } catch (err) {
    console.error('Erro ANTT:', err.message);
    res.status(500).json({ 
      status: 'error', 
      info: {}, 
      obs: 'ANTT indisponível ou erro de conexão: ' + err.message.substring(0, 100) 
    });
  }
});

const PORT = process.env.PORT || 10000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Servidor rodando na porta ${PORT}`);
});
