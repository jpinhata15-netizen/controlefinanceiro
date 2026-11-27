import datetime
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule

def criar_aba_mes(wb, nome_aba, titulo_mes, dados_entradas=None, dados_despesas=None):
    ws = wb.create_sheet(title=nome_aba)
    ws.views.sheetView[0].showGridLines = True

    # -------------------------------------------------------------
    # Paleta de Cores Premium (Navy Slate & Clean Modern Finance)
    # -------------------------------------------------------------
    C_HEADER_BG = "0F172A"       # Slate 900
    C_HEADER_SUB = "1E293B"      # Slate 800
    C_CARD_LABEL_BG = "F1F5F9"   # Slate 100
    C_CARD_VALUE_BG = "FFFFFF"   # Branco puro
    C_CARD_BORDER = "CBD5E1"     # Slate 300
    C_TEXT_MUTED = "64748B"      # Slate 500
    C_BORDER_LIGHT = "E2E8F0"    # Slate 200

    # Cores de Status / Destaques
    C_GREEN_DARK = "065F46"      # Verde escuro nobre (Emerald 800)
    C_GREEN_BG = "D1FAE5"        # Fundo verde menta suave (Emerald 100)
    C_GREEN_BANNER = "064E3B"    # Verde floresta escuro

    C_RED_DARK = "991B1B"        # Vermelho escuro nobre (Red 800)
    C_RED_BG = "FEE2E2"          # Fundo vermelho pastel suave (Rose 100)

    C_AMBER_DARK = "92400E"      # Âmbar escuro (Amber 800)
    C_AMBER_BG = "FEF3C7"        # Âmbar pastel suave (Amber 100)

    C_BLUE_TEXT = "1D4ED8"       # Azul royal
    C_TEAL_TEXT = "0F766E"       # Teal esmeralda

    # Estilos de Bordas
    side_light = Side(border_style="thin", color=C_BORDER_LIGHT)
    side_card = Side(border_style="thin", color=C_CARD_BORDER)
    side_double = Side(border_style="double", color="334155")
    side_thick_top = Side(border_style="thin", color="94A3B8")

    border_cell = Border(left=side_light, right=side_light, top=side_light, bottom=side_light)
    border_subtotal = Border(top=side_thick_top, bottom=side_double, left=side_light, right=side_light)

    # -------------------------------------------------------------
    # 1. CABEÇALHO DO TOPO (Linhas 1 e 2)
    # -------------------------------------------------------------
    ws.merge_cells("A1:G1")
    t1 = ws["A1"]
    t1.value = f"📊 CONTROLE FINANCEIRO MENSAL — {titulo_mes.upper()}"
    t1.font = Font(name="Segoe UI", size=15, bold=True, color="FFFFFF")
    t1.fill = PatternFill(start_color=C_HEADER_BG, end_color=C_HEADER_BG, fill_type="solid")
    t1.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 36

    ws.merge_cells("A2:G2")
    s1 = ws["A2"]
    s1.value = "Gestão integrada no mesmo mês: Entradas (Receitas), Despesas (Gastos), Quitações e Saldo Disponível"
    s1.font = Font(name="Segoe UI", size=9, italic=True, color="94A3B8")
    s1.fill = PatternFill(start_color=C_HEADER_SUB, end_color=C_HEADER_SUB, fill_type="solid")
    s1.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[2].height = 20
    ws.row_dimensions[3].height = 8

    # -------------------------------------------------------------
    # 2. CARDS DO DASHBOARD CONSOLIDADO (Linhas 4 e 5)
    # Fórmulas apontam diretamente para os subtotais desta mesma aba:
    # Subtotal Entradas: D24
    # Subtotal Despesas: D129
    # -------------------------------------------------------------
    cards = [
        {
            "start": "A", "end": "A",
            "title": "TOTAL ENTRADAS",
            "formula": "=D24",
            "format": 'R$ #,##0.00',
            "color": C_GREEN_DARK
        },
        {
            "start": "B", "end": "B",
            "title": "TOTAL DESPESAS",
            "formula": "=D129",
            "format": 'R$ #,##0.00',
            "color": C_HEADER_BG
        },
        {
            "start": "C", "end": "C",
            "title": "SALDO DO MÊS",
            "formula": "=A5-B5",
            "format": 'R$ #,##0.00',
            "color": C_BLUE_TEXT
        },
        {
            "start": "D", "end": "D",
            "title": "TOTAL JÁ PAGO",
            "formula": '=SUMIF(E29:E128, "Pago - conta quitada", D29:D128)',
            "format": 'R$ #,##0.00',
            "color": C_GREEN_DARK
        },
        {
            "start": "E", "end": "E",
            "title": "TOTAL PENDENTE",
            "formula": '=SUMIF(E29:E128, "Pendente", D29:D128)',
            "format": 'R$ #,##0.00',
            "color": C_RED_DARK
        },
        {
            "start": "F", "end": "F",
            "title": "% RENDA GASTA",
            "formula": '=IF(A5>0, B5/A5, 0)',
            "format": '0.0%',
            "color": C_AMBER_DARK
        },
        {
            "start": "G", "end": "G",
            "title": "TAXA QUITAÇÃO",
            "formula": '=IF(B5>0, D5/B5, 0)',
            "format": '0.0%',
            "color": C_TEAL_TEXT
        }
    ]

    ws.row_dimensions[4].height = 20
    ws.row_dimensions[5].height = 32

    for c in cards:
        c_col = c["start"]
        t_cell = ws[f"{c_col}4"]
        t_cell.value = c["title"]
        t_cell.font = Font(name="Segoe UI", size=9, bold=True, color=C_TEXT_MUTED)
        t_cell.alignment = Alignment(horizontal="center", vertical="center")
        t_cell.fill = PatternFill(start_color=C_CARD_LABEL_BG, end_color=C_CARD_LABEL_BG, fill_type="solid")

        v_cell = ws[f"{c_col}5"]
        v_cell.value = c["formula"]
        v_cell.font = Font(name="Segoe UI", size=13, bold=True, color=c["color"])
        v_cell.alignment = Alignment(horizontal="center", vertical="center")
        v_cell.fill = PatternFill(start_color=C_CARD_VALUE_BG, end_color=C_CARD_VALUE_BG, fill_type="solid")
        v_cell.number_format = c["format"]

        col_i = openpyxl.utils.column_index_from_string(c_col)
        ws.cell(row=4, column=col_i).border = Border(top=side_card, left=side_card, right=side_card, bottom=Side(border_style="thin", color=C_BORDER_LIGHT))
        ws.cell(row=5, column=col_i).border = Border(bottom=side_card, left=side_card, right=side_card, top=Side(border_style=None))

    ws.row_dimensions[6].height = 8

    # Faixa de Instrução Rápida
    ws.merge_cells("A7:G7")
    inst = ws["A7"]
    inst.value = "💡 DICA: Preencha suas Entradas na tabela verde e seus Gastos na tabela azul. O saldo e as cores mudam sozinhos conforme você quita ou recebe!"
    inst.font = Font(name="Segoe UI", size=9, bold=False, color="1E3A8A")
    inst.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    inst.fill = PatternFill(start_color="EFF6FF", end_color="EFF6FF", fill_type="solid")
    for col_i in range(1, 8):
        ws.cell(row=7, column=col_i).border = Border(top=Side(border_style="thin", color="BFDBFE"), bottom=Side(border_style="thin", color="BFDBFE"))
    ws.row_dimensions[7].height = 24
    ws.row_dimensions[8].height = 8

    # -------------------------------------------------------------
    # 3. SEÇÃO DE ENTRADAS & RECEITAS (Linhas 9 a 24)
    # -------------------------------------------------------------
    ws.merge_cells("A9:G9")
    b_ent = ws["A9"]
    b_ent.value = "💰 1. ENTRADAS & RECEITAS (GANHOS DO MÊS)"
    b_ent.font = Font(name="Segoe UI", size=11, bold=True, color="FFFFFF")
    b_ent.fill = PatternFill(start_color=C_GREEN_BANNER, end_color=C_GREEN_BANNER, fill_type="solid")
    b_ent.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[9].height = 26

    col_headers_ent = [
        ("A", "Data", 14),
        ("B", "Descrição da Entrada / Ganho", 36),
        ("C", "Categoria da Receita", 24),
        ("D", "Valor (R$)", 18),
        ("E", "Situação (automática)", 22),
        ("F", "Conta / Forma Recebimento", 26),
        ("G", "Observações", 28)
    ]
    ws.row_dimensions[10].height = 26
    for col_letter, title_text, width in col_headers_ent:
        h_cell = ws[f"{col_letter}10"]
        h_cell.value = title_text
        h_cell.font = Font(name="Segoe UI", size=9, bold=True, color="FFFFFF")
        h_cell.fill = PatternFill(start_color=C_GREEN_DARK, end_color=C_GREEN_DARK, fill_type="solid")
        h_cell.alignment = Alignment(horizontal="center", vertical="center")
        h_cell.border = Border(top=side_card, bottom=side_card, left=side_light, right=side_light)
        ws.column_dimensions[col_letter].width = width

    # Validação Categoria Entradas
    cat_entradas = [
        "Salário / Pró-Labore",
        "Renda Extra / Freelance",
        "Rendimentos / Investimentos",
        "Benefícios (VR / VA)",
        "Comissões / Bônus",
        "Vendas / Desapego",
        "Reembolsos",
        "Outros"
    ]
    dv_cat_ent = DataValidation(type="list", formula1=f'"{",".join(cat_entradas)}"', allow_blank=True, showDropDown=False)
    dv_cat_ent.errorStyle = "information"
    dv_cat_ent.error = "Selecione uma categoria da lista ou digite a sua."
    dv_cat_ent.errorTitle = "Categoria de Entrada"
    ws.add_data_validation(dv_cat_ent)
    dv_cat_ent.add("C11:C23")

    # Linhas de Entradas (11 a 23 = 13 slots)
    for idx, r in enumerate(range(11, 24)):
        ws.row_dimensions[r].height = 22
        if dados_entradas and idx < len(dados_entradas):
            dt_v, desc_v, cat_v, prc_v, cta_v, obs_v = dados_entradas[idx]
            ws[f"A{r}"].value = dt_v
            ws[f"B{r}"].value = desc_v
            ws[f"C{r}"].value = cat_v
            ws[f"D{r}"].value = prc_v
            ws[f"F{r}"].value = cta_v
            ws[f"G{r}"].value = obs_v

        # Situação automática:
        ws[f"E{r}"].value = f'=IF(AND(A{r}="",B{r}=""),"",IF(F{r}<>"","Recebido","A Receber"))'

        ws[f"A{r}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"A{r}"].font = Font(name="Segoe UI", size=10)
        ws[f"A{r}"].number_format = 'DD/MM/YYYY'

        ws[f"B{r}"].alignment = Alignment(horizontal="left", vertical="center")
        ws[f"B{r}"].font = Font(name="Segoe UI", size=10)

        ws[f"C{r}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"C{r}"].font = Font(name="Segoe UI", size=10)

        ws[f"D{r}"].alignment = Alignment(horizontal="right", vertical="center")
        ws[f"D{r}"].font = Font(name="Segoe UI", size=10)
        ws[f"D{r}"].number_format = 'R$ #,##0.00'

        ws[f"E{r}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"E{r}"].font = Font(name="Segoe UI", size=10, bold=True)

        ws[f"F{r}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"F{r}"].font = Font(name="Segoe UI", size=10)

        ws[f"G{r}"].alignment = Alignment(horizontal="left", vertical="center")
        ws[f"G{r}"].font = Font(name="Segoe UI", size=10)

        for cl in ["A", "B", "C", "D", "E", "F", "G"]:
            ws[f"{cl}{r}"].border = border_cell

    # Linha 24: Subtotal de Entradas
    ws.merge_cells("A24:C24")
    sub_ent_label = ws["A24"]
    sub_ent_label.value = "TOTAL DE ENTRADAS DO MÊS:"
    sub_ent_label.font = Font(name="Segoe UI", size=10, bold=True, color="065F46")
    sub_ent_label.alignment = Alignment(horizontal="right", vertical="center")

    sub_ent_val = ws["D24"]
    sub_ent_val.value = "=SUM(D11:D23)"
    sub_ent_val.font = Font(name="Segoe UI", size=11, bold=True, color="065F46")
    sub_ent_val.alignment = Alignment(horizontal="right", vertical="center")
    sub_ent_val.number_format = 'R$ #,##0.00'
    sub_ent_val.fill = PatternFill(start_color="ECFDF5", end_color="ECFDF5", fill_type="solid")

    ws["E24"].value = '=COUNTIF(E11:E23, "Recebido") & " recebidos"'
    ws["E24"].font = Font(name="Segoe UI", size=9, italic=True, color=C_TEXT_MUTED)
    ws["E24"].alignment = Alignment(horizontal="center", vertical="center")

    for cl in ["A", "B", "C", "D", "E", "F", "G"]:
        ws[f"{cl}24"].border = border_subtotal
    ws.row_dimensions[24].height = 24

    # Formatação condicional para Entradas
    range_tab_ent = "A11:G23"
    rule_recebido = FormulaRule(
        formula=['$E11="Recebido"'],
        stopIfTrue=False,
        fill=PatternFill(start_color=C_GREEN_BG, end_color=C_GREEN_BG, fill_type="solid"),
        font=Font(name="Segoe UI", size=10, color=C_GREEN_DARK)
    )
    rule_a_receber = FormulaRule(
        formula=['$E11="A Receber"'],
        stopIfTrue=False,
        fill=PatternFill(start_color=C_AMBER_BG, end_color=C_AMBER_BG, fill_type="solid"),
        font=Font(name="Segoe UI", size=10, color=C_AMBER_DARK)
    )
    ws.conditional_formatting.add(range_tab_ent, rule_recebido)
    ws.conditional_formatting.add(range_tab_ent, rule_a_receber)

    ws.row_dimensions[25].height = 14

    # -------------------------------------------------------------
    # 4. SEÇÃO DE DESPESAS & GASTOS (Linhas 26 a 129)
    # -------------------------------------------------------------
    ws.merge_cells("A26:G26")
    b_desp = ws["A26"]
    b_desp.value = "💳 2. DESPESAS & CONTAS (GASTOS DO MÊS)"
    b_desp.font = Font(name="Segoe UI", size=11, bold=True, color="FFFFFF")
    b_desp.fill = PatternFill(start_color=C_HEADER_BG, end_color=C_HEADER_BG, fill_type="solid")
    b_desp.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[26].height = 26

    ws.merge_cells("A27:G27")
    sub_desp_info = ws["A27"]
    sub_desp_info.value = "Preencha suas despesas abaixo. Ao informar os 'Dados do Pagamento', o status muda automaticamente para 'Pago - conta quitada' e a linha fica verde!"
    sub_desp_info.font = Font(name="Segoe UI", size=8.5, italic=True, color="475569")
    sub_desp_info.fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
    sub_desp_info.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    for col_i in range(1, 8):
        ws.cell(row=27, column=col_i).border = Border(top=side_light, bottom=side_light)
    ws.row_dimensions[27].height = 18

    col_headers_desp = [
        ("A", "Data", 14),
        ("B", "Descrição da Despesa", 36),
        ("C", "Categoria do Gasto", 24),
        ("D", "Valor (R$)", 18),
        ("E", "Situação (automática)", 24),
        ("F", "Dados do Pagamento", 26),
        ("G", "Observações", 28)
    ]
    ws.row_dimensions[28].height = 26
    for col_letter, title_text, width in col_headers_desp:
        h_cell = ws[f"{col_letter}28"]
        h_cell.value = title_text
        h_cell.font = Font(name="Segoe UI", size=9, bold=True, color="FFFFFF")
        h_cell.fill = PatternFill(start_color=C_HEADER_SUB, end_color=C_HEADER_SUB, fill_type="solid")
        h_cell.alignment = Alignment(horizontal="center", vertical="center")
        h_cell.border = Border(top=side_card, bottom=side_card, left=side_light, right=side_light)

    # Validação Categoria Despesas
    cat_despesas = [
        "Moradia", "Alimentação", "Transporte", "Saúde", "Educação",
        "Lazer", "Contas & Serviços", "Cartão de Crédito", "Cuidados Pessoais",
        "Investimentos", "Impostos & Taxas", "Outros"
    ]
    dv_cat_desp = DataValidation(type="list", formula1=f'"{",".join(cat_despesas)}"', allow_blank=True, showDropDown=False)
    dv_cat_desp.errorStyle = "information"
    dv_cat_desp.error = "Selecione uma categoria da lista ou digite a sua."
    dv_cat_desp.errorTitle = "Categoria de Despesa"
    ws.add_data_validation(dv_cat_desp)
    dv_cat_desp.add("C29:C128")

    # Linhas de Despesas (29 a 128 = 100 slots)
    for idx, r in enumerate(range(29, 129)):
        ws.row_dimensions[r].height = 22
        if dados_despesas and idx < len(dados_despesas):
            dt_v, desc_v, cat_v, prc_v, pgto_v, obs_v = dados_despesas[idx]
            ws[f"A{r}"].value = dt_v
            ws[f"B{r}"].value = desc_v
            ws[f"C{r}"].value = cat_v
            ws[f"D{r}"].value = prc_v
            ws[f"F{r}"].value = pgto_v
            ws[f"G{r}"].value = obs_v

        # Situação automática:
        ws[f"E{r}"].value = f'=IF(AND(A{r}="",B{r}=""),"",IF(F{r}<>"","Pago - conta quitada","Pendente"))'

        ws[f"A{r}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"A{r}"].font = Font(name="Segoe UI", size=10)
        ws[f"A{r}"].number_format = 'DD/MM/YYYY'

        ws[f"B{r}"].alignment = Alignment(horizontal="left", vertical="center")
        ws[f"B{r}"].font = Font(name="Segoe UI", size=10)

        ws[f"C{r}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"C{r}"].font = Font(name="Segoe UI", size=10)

        ws[f"D{r}"].alignment = Alignment(horizontal="right", vertical="center")
        ws[f"D{r}"].font = Font(name="Segoe UI", size=10)
        ws[f"D{r}"].number_format = 'R$ #,##0.00'

        ws[f"E{r}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"E{r}"].font = Font(name="Segoe UI", size=10, bold=True)

        ws[f"F{r}"].alignment = Alignment(horizontal="center", vertical="center")
        ws[f"F{r}"].font = Font(name="Segoe UI", size=10)

        ws[f"G{r}"].alignment = Alignment(horizontal="left", vertical="center")
        ws[f"G{r}"].font = Font(name="Segoe UI", size=10)

        for cl in ["A", "B", "C", "D", "E", "F", "G"]:
            ws[f"{cl}{r}"].border = border_cell

    # Linha 129: Subtotal de Despesas
    ws.merge_cells("A129:C129")
    sub_desp_label = ws["A129"]
    sub_desp_label.value = "TOTAL DE DESPESAS DO MÊS:"
    sub_desp_label.font = Font(name="Segoe UI", size=10, bold=True, color=C_HEADER_BG)
    sub_desp_label.alignment = Alignment(horizontal="right", vertical="center")

    sub_desp_val = ws["D129"]
    sub_desp_val.value = "=SUM(D29:D128)"
    sub_desp_val.font = Font(name="Segoe UI", size=11, bold=True, color=C_HEADER_BG)
    sub_desp_val.alignment = Alignment(horizontal="right", vertical="center")
    sub_desp_val.number_format = 'R$ #,##0.00'
    sub_desp_val.fill = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")

    ws["E129"].value = '=COUNTIF(E29:E128, "Pago - conta quitada") & " pagas"'
    ws["E129"].font = Font(name="Segoe UI", size=9, italic=True, color=C_TEXT_MUTED)
    ws["E129"].alignment = Alignment(horizontal="center", vertical="center")

    for cl in ["A", "B", "C", "D", "E", "F", "G"]:
        ws[f"{cl}129"].border = border_subtotal
    ws.row_dimensions[129].height = 24

    # Formatação condicional para Despesas
    range_tab_desp = "A29:G128"
    rule_pago = FormulaRule(
        formula=['$E29="Pago - conta quitada"'],
        stopIfTrue=False,
        fill=PatternFill(start_color=C_GREEN_BG, end_color=C_GREEN_BG, fill_type="solid"),
        font=Font(name="Segoe UI", size=10, color=C_GREEN_DARK)
    )
    rule_pendente = FormulaRule(
        formula=['$E29="Pendente"'],
        stopIfTrue=False,
        fill=PatternFill(start_color=C_RED_BG, end_color=C_RED_BG, fill_type="solid"),
        font=Font(name="Segoe UI", size=10, color=C_RED_DARK)
    )
    ws.conditional_formatting.add(range_tab_desp, rule_pago)
    ws.conditional_formatting.add(range_tab_desp, rule_pendente)

    # Congelar painéis: Linha 6 (mantém Cabeçalho e os 7 Cards fixos no topo ao rolar!)
    ws.freeze_panes = "A6"
    return ws


def criar_planilha():
    wb = openpyxl.Workbook()
    # Remove aba padrão para criar as nossas ordenadas
    wb.remove(wb.active)

    # Dados de Exemplo para Outubro 2026
    dados_entradas_exemplo = [
        (datetime.date(2026, 10, 5), "Salário Mensal Principal", "Salário / Pró-Labore", 5500.00, "05/10 - Pix Nubank", "Creditado em conta"),
        (datetime.date(2026, 10, 10), "Freelance de Consultoria / Projeto", "Renda Extra / Freelance", 1200.00, "10/10 - Pix Inter", "Cliente PJ"),
        (datetime.date(2026, 10, 15), "Venda de Equipamento Usado", "Vendas / Desapego", 350.00, "15/10 - Dinheiro", "Comprador retirou"),
        (datetime.date(2026, 10, 20), "Adiantamento Salarial / Vale", "Salário / Pró-Labore", 1000.00, "", "Previsão dia 20"),
        (datetime.date(2026, 10, 25), "Rendimentos CDB & Dividendos", "Rendimentos / Investimentos", 145.80, "", "Previsão corretora")
    ]

    dados_despesas_exemplo = [
        (datetime.date(2026, 10, 5), "Aluguel e Condomínio", "Moradia", 1850.00, "05/10 - Pix Itaú", "Comprovante arquivado"),
        (datetime.date(2026, 10, 8), "Supermercado Mensal", "Alimentação", 685.40, "08/10 - Cartão Débito", "Compras para o mês"),
        (datetime.date(2026, 10, 10), "Farmácia e Remédios", "Saúde", 145.90, "10/10 - Pix", "Medicamentos de uso contínuo"),
        (datetime.date(2026, 10, 15), "Plano de Saúde", "Saúde", 420.00, "", "Vencimento dia 15"),
        (datetime.date(2026, 10, 18), "Energia Elétrica", "Contas & Serviços", 168.30, "", "Conta Enel"),
        (datetime.date(2026, 10, 20), "Combustível do Mês", "Transporte", 280.00, "20/10 - Cartão Crédito", "Posto Shell"),
        (datetime.date(2026, 10, 22), "Internet Fibra Óptica", "Contas & Serviços", 119.90, "", "Vencimento dia 22"),
        (datetime.date(2026, 10, 25), "Jantar e Cinema em Família", "Lazer", 195.00, "", "Programado para o sábado"),
        (datetime.date(2026, 10, 28), "Curso de Especialização", "Educação", 250.00, "", "Mensalidade da pós")
    ]

    # 1. Aba do Mês Atual (Outubro 2026) já com exemplos para você testar e usar
    criar_aba_mes(wb, "Outubro 2026", "Outubro 2026", dados_entradas_exemplo, dados_despesas_exemplo)

    # 2. Próximos meses já criados e limpos para você usar
    criar_aba_mes(wb, "Novembro 2026", "Novembro 2026")
    criar_aba_mes(wb, "Dezembro 2026", "Dezembro 2026")

    # 3. Aba Modelo Limpa (para você duplicar para qualquer mês futuro com 1 clique)
    criar_aba_mes(wb, "Mês Modelo (Copiar)", "Mês Modelo")

    # Salva o arquivo final
    nome_arquivo = "Controle_de_Gastos_Pessoais.xlsx"
    wb.save(nome_arquivo)
    print(f"Planilha '{nome_arquivo}' gerada com sucesso com tudo consolidado na mesma aba por mês!")

if __name__ == "__main__":
    criar_planilha()
