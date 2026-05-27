const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
app.use(cors());
app.use(express.json());

// 🔹 Consulta de Placa (API Real Gratuita - BrasilAPI)
app.get('/api/placa/:placa', async (req, res) => {
  try {
    const placa = req.params.placa.toUpperCase().replace(/[-\s]/g, '');
    const { data } = await axios.get(`https://brasilapi.com.br/api/veiculos/v1/${placa}`);
    res.json({ status: 'valid', info: data, obs: 'Fonte: BrasilAPI' });
  } catch (err) {
    res.status(404).json({ status: 'invalid', info: {}, obs: 'Placa não encontrada' });
  }
});

// 🔹 Consulta CIOT/RNTRC (ANTT)
app.post('/api/antt', async (req, res) => {
  const { tipo, codigo } = req.body;
  
  try {
    const url = 'https://consultapublica.antt.gov.br/Site/ConsultaCIOT.aspx';
    
    const page = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const $ = cheerio.load(page.data);
    const viewState = $('#__VIEWSTATE').val();
    const viewStateGen = $('#__VIEWSTATEGENERATOR').val();
    
    const payload = new URLSearchParams({
      '__VIEWSTATE': viewState,
      '__VIEWSTATEGENERATOR': viewStateGen,
      '__EVENTVALIDATION': $('#__EVENTVALIDATION').val(),
      'txtNumero': codigo,
      'btnConsultar.x': '10',
      'btnConsultar.y': '10'
    });

    const resp = await axios.post(url, payload, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      }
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
          'CIOT': cells.eq(0).text().trim(),
          'Valor': cells.eq(1).text().trim(),
          'Embarcador': cells.eq(2).text().trim(),
          'Destino': cells.eq(3).text().trim()
        };
      } else {
        info = {
          'RNTRC': cells.eq(0).text().trim(),
          'Razão Social': cells.eq(1).text().trim(),
          'Situação': cells.eq(2).text().trim()
        };
      }
    }

    res.json({ status: 'valid', info, obs: 'Dados da ANTT' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ status: 'error', info: {}, obs: 'ANTT indisponível' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ Servidor rodando na porta ${PORT}`));
