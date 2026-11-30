import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ClientResponseError } from 'pocketbase'
import pb from '@/lib/pocketbase/client'
import {
  carregarTudo,
  mapearAviso,
  mapearLead,
  mapearNotificacao,
  type SolarData,
} from '@/lib/pb-data'
import { calcularPreco, comissaoDoDocumento } from '@/lib/comissao'
import { somenteDigitos } from '@/lib/format'
import { pedidoTravado } from '@/types'
import type {
  Aviso,
  Cliente,
  CondicaoPagamento,
  Configuracoes,
  Documento,
  GrupoFilho,
  Lead,
  Notificacao,
  PoliticaComissao,
  Produto,
  ProdutoVendedor,
  Sessao,
  SolarDatabase,
  StatusDocumento,
  TabelaPreco,
  Vendedor,
} from '@/types'
