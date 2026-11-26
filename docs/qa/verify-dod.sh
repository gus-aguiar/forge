#!/usr/bin/env bash
# ==============================================================================
# Card Forge — Gate de Definition of Done & Regressão Determinística [US-05]
# Owner: Sentinel (Forge QA & Regressão) | Licença: GPL-3.0
#
# Executa em sequência (sem ocultar nem resumir saídas reais):
#   Check 1 — Guardião da Regra de Ouro (git diff master...HEAD + working tree)
#   Check 2 — Testes Unitários + Checkstyle (forge-game & forge-gui com JDK 17)
#   Check 3 — Regressão Determinística AI vs AI (sim -s 42 e sim -s 1337)
# ==============================================================================
set -euo pipefail

ALLOWED_REGEX=""
BASE_REF="${FORGE_BASE_REF:-master}"

usage() {
    cat <<'EOF'
Uso: ./docs/qa/verify-dod.sh [--allowed-regex "<regex>"] [--base-ref "<ref>"]

Opções:
  --allowed-regex "<regex>"  Valida que 100% dos arquivos alterados (em relação a
                             master...HEAD e no working tree local) casam com a
                             expressão regular informada (ex.: '^docs/qa/').
  --base-ref "<ref>"         Branch/ref base para comparação git diff (default: master).
  -h, --help                 Exibe esta ajuda.

Variáveis de ambiente suportadas:
  FORGE_JAVA17_HOME          Caminho do JDK 17 (default: /usr/lib/jvm/java-17-openjdk-amd64)
  FORGE_SIM_DIR              Diretório contendo forge.sh e o jar CLI compilado.
                             Ordem de resolução quando omitido:
                               1) <repo>/forge-installer/target/forge-installer-2.0.17-SNAPSHOT
                               2) /home/gustavo/Documents/workprojects/forge-clone/forge-installer/target/forge-installer-2.0.17-SNAPSHOT
  FORGE_PRECONS_DIR          Diretório de precons de Quest usado nas simulações
                             (default: /home/gustavo/Documents/workprojects/forge-clone/forge-gui/res/quest/precons)
EOF
}

while [[ $# -gt 0 ]]; do
    case "$1" in
        --allowed-regex)
            if [[ $# -lt 2 || -z "${2:-}" ]]; then
                echo "[FAIL] --allowed-regex exige um argumento não-vazio." >&2
                exit 2
            fi
            ALLOWED_REGEX="$2"
            shift 2
            ;;
        --allowed-regex=*)
            ALLOWED_REGEX="${1#*=}"
            if [[ -z "$ALLOWED_REGEX" ]]; then
                echo "[FAIL] --allowed-regex exige um argumento não-vazio." >&2
                exit 2
            fi
            shift
            ;;
        --base-ref)
            if [[ $# -lt 2 || -z "${2:-}" ]]; then
                echo "[FAIL] --base-ref exige um argumento não-vazio." >&2
                exit 2
            fi
            BASE_REF="$2"
            shift 2
            ;;
        --base-ref=*)
            BASE_REF="${1#*=}"
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "[FAIL] Opção desconhecida: $1" >&2
            usage >&2
            exit 2
            ;;
    esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$REPO_ROOT"

# Ambiente Java 17 obrigatório (maven-enforcer-plugin exige Java 17 exato)
export JAVA_HOME="${FORGE_JAVA17_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
if [[ ! -x "$JAVA_HOME/bin/java" ]]; then
    echo "[FAIL] JDK 17 não encontrado em JAVA_HOME=$JAVA_HOME" >&2
    exit 1
fi
export PATH="$JAVA_HOME/bin:$PATH"

# Resolução de FORGE_SIM_DIR com fallback automático para o baseline compilado
DEFAULT_LOCAL_SIM_DIR="$REPO_ROOT/forge-installer/target/forge-installer-2.0.17-SNAPSHOT"
DEFAULT_CLONE_SIM_DIR="/home/gustavo/Documents/workprojects/forge-clone/forge-installer/target/forge-installer-2.0.17-SNAPSHOT"
if [[ -n "${FORGE_SIM_DIR:-}" ]]; then
    RESOLVED_SIM_DIR="$FORGE_SIM_DIR"
elif [[ -x "$DEFAULT_LOCAL_SIM_DIR/forge.sh" ]]; then
    RESOLVED_SIM_DIR="$DEFAULT_LOCAL_SIM_DIR"
else
    RESOLVED_SIM_DIR="$DEFAULT_CLONE_SIM_DIR"
fi

DEFAULT_CLONE_PRECONS="/home/gustavo/Documents/workprojects/forge-clone/forge-gui/res/quest/precons"
if [[ -n "${FORGE_PRECONS_DIR:-}" ]]; then
    RESOLVED_PRECONS_DIR="$FORGE_PRECONS_DIR"
elif [[ -d "$DEFAULT_CLONE_PRECONS" ]]; then
    RESOLVED_PRECONS_DIR="$DEFAULT_CLONE_PRECONS"
else
    RESOLVED_PRECONS_DIR="$REPO_ROOT/forge-gui/res/quest/precons"
fi

TMP_DIR="$(mktemp -d -t forge-verify-dod-XXXXXX)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "=============================================================================="
echo " CARD FORGE — GATE DE DEFINITION OF DONE & REGRESSÃO (verify-dod.sh)"
echo "=============================================================================="
echo "Repo Root         : $REPO_ROOT"
echo "Git Branch / HEAD : $(git rev-parse --abbrev-ref HEAD) ($(git rev-parse --short HEAD))"
echo "Base Ref          : $BASE_REF ($(git rev-parse --short "$BASE_REF"))"
echo "JAVA_HOME         : $JAVA_HOME"
echo "FORGE_SIM_DIR     : $RESOLVED_SIM_DIR"
echo "FORGE_PRECONS_DIR : $RESOLVED_PRECONS_DIR"
if [[ -n "$ALLOWED_REGEX" ]]; then
    echo "Allowed Regex     : $ALLOWED_REGEX"
else
    echo "Allowed Regex     : (não restrito por agente — apenas proteção da Regra de Ouro)"
fi
echo "------------------------------------------------------------------------------"
java -version 2>&1
echo "=============================================================================="
echo ""

# ==============================================================================
# CHECK 1 — Guardião da Regra de Ouro (git diff & git status)
# ==============================================================================
echo "=============================================================================="
echo " [CHECK 1/3] Guardião da Regra de Ouro (Auditoria de Escopo Git)"
echo "=============================================================================="

echo "--- git diff --stat ${BASE_REF}...HEAD ---"
git diff --stat "${BASE_REF}...HEAD"

echo ""
echo "--- git diff --name-only ${BASE_REF}...HEAD ---"
COMMITTED_DIFF="$(git diff --name-only "${BASE_REF}...HEAD")"
if [[ -n "$COMMITTED_DIFF" ]]; then
    printf '%s\n' "$COMMITTED_DIFF"
else
    echo "(nenhum commit divergente em relação a ${BASE_REF})"
fi

echo ""
echo "--- git status --porcelain -uall ---"
PORCELAIN_STATUS="$(git status --porcelain -uall)"
if [[ -n "$PORCELAIN_STATUS" ]]; then
    printf '%s\n' "$PORCELAIN_STATUS"
else
    echo "(working tree limpo)"
fi

STAGED_FILES="$(git diff --cached --name-only)"
UNSTAGED_FILES="$(git diff --name-only)"
UNTRACKED_FILES="$(git ls-files --others --exclude-standard)"

ALL_TOUCHED_RAW="$(printf '%s\n%s\n%s\n%s\n' \
    "$COMMITTED_DIFF" \
    "$STAGED_FILES" \
    "$UNSTAGED_FILES" \
    "$UNTRACKED_FILES" | sed '/^$/d' | sort -u)"

# 1a. Proibição absoluta de staging/commit de metadados locais .maestri/
MAESTRI_TRACKED="$(printf '%s\n%s\n' "$COMMITTED_DIFF" "$STAGED_FILES" | grep -E '^\.maestri(/|$)' || true)"
if [[ -n "$MAESTRI_TRACKED" ]]; then
    echo ""
    echo "[FAIL] [CHECK 1/3] Diretório interno '.maestri/' foi adicionado ao índice/commit!" >&2
    printf '%s\n' "$MAESTRI_TRACKED" >&2
    exit 1
fi

# 1b. Regra de Ouro: Módulos intocáveis do motor e cardsfolder
FORBIDDEN_REGEX='^(forge-core|forge-game|forge-ai|forge-gui/res/cardsfolder)/'
FORBIDDEN_HITS="$(printf '%s\n' "$ALL_TOUCHED_RAW" | grep -E "$FORBIDDEN_REGEX" || true)"
if [[ -n "$FORBIDDEN_HITS" ]]; then
    echo ""
    echo "[FAIL] [CHECK 1/3] VIOLAÇÃO DA REGRA DE OURO DETECTADA!" >&2
    echo "Arquivos tocados em módulos estritamente proibidos (${FORBIDDEN_REGEX}):" >&2
    printf '  - %s\n' $FORBIDDEN_HITS >&2
    exit 1
fi
echo ""
echo "[OK] Zero arquivos tocados em forge-core/, forge-game/, forge-ai/ ou forge-gui/res/cardsfolder/."

# 1c. Validação opcional de escopo por agente (--allowed-regex)
# Ignora exclusivamente arquivos untracked em .maestri/ (metadados injetados pelo canvas Maestri)
SCOPE_CANDIDATES="$(printf '%s\n%s\n%s\n' "$COMMITTED_DIFF" "$STAGED_FILES" "$UNSTAGED_FILES" | sed '/^$/d')"
if [[ -n "$UNTRACKED_FILES" ]]; then
    NON_MAESTRI_UNTRACKED="$(printf '%s\n' "$UNTRACKED_FILES" | grep -Ev '^\.maestri(/|$)' || true)"
    if [[ -n "$NON_MAESTRI_UNTRACKED" ]]; then
        SCOPE_CANDIDATES="$(printf '%s\n%s\n' "$SCOPE_CANDIDATES" "$NON_MAESTRI_UNTRACKED" | sed '/^$/d')"
    fi
fi
SCOPE_CANDIDATES="$(printf '%s\n' "$SCOPE_CANDIDATES" | sed '/^$/d' | sort -u)"

if [[ -n "$ALLOWED_REGEX" ]]; then
    if [[ -n "$SCOPE_CANDIDATES" ]]; then
        OUT_OF_SCOPE="$(printf '%s\n' "$SCOPE_CANDIDATES" | grep -Ev "$ALLOWED_REGEX" || true)"
        if [[ -n "$OUT_OF_SCOPE" ]]; then
            echo ""
            echo "[FAIL] [CHECK 1/3] Arquivos fora do escopo permitido (--allowed-regex '$ALLOWED_REGEX'):" >&2
            while IFS= read -r bad_file; do
                [[ -n "$bad_file" ]] && echo "  - $bad_file" >&2
            done <<< "$OUT_OF_SCOPE"
            exit 1
        fi
        echo "[OK] Todos os arquivos alterados respeitam --allowed-regex '$ALLOWED_REGEX':"
        while IFS= read -r ok_file; do
            [[ -n "$ok_file" ]] && echo "  - $ok_file"
        done <<< "$SCOPE_CANDIDATES"
    else
        echo "[OK] Nenhum arquivo alterado para validar contra --allowed-regex '$ALLOWED_REGEX'."
    fi
fi

echo "[PASS] [CHECK 1/3] Guardião da Regra de Ouro aprovado."
echo ""

# ==============================================================================
# CHECK 2 — Testes Unitários + Checkstyle (forge-game & forge-gui)
# ==============================================================================
echo "=============================================================================="
echo " [CHECK 2/3] Testes Unitários + Checkstyle (mvn -B test -pl forge-game,forge-gui -am)"
echo "=============================================================================="

MVN_LOG="$TMP_DIR/mvn-test.log"
if ! mvn -B test -pl forge-game,forge-gui -am 2>&1 | tee "$MVN_LOG"; then
    echo ""
    echo "[FAIL] [CHECK 2/3] Falha na execução do Maven (test + checkstyle)." >&2
    exit 1
fi

# Validação explícita de Checkstyle (5 módulos no reator: forge, forge-core, forge-game, forge-ai, forge-gui)
CHECKSTYLE_ZERO_COUNT="$(tr -d '\r' < "$MVN_LOG" | grep -Ec '^\[INFO\] You have 0 Checkstyle violations\.$' || true)"
CHECKSTYLE_VIOLATION_LINES="$(tr -d '\r' < "$MVN_LOG" | grep -E '^\[INFO\] There (is|are) [0-9]+ error' || true)"
if [[ -n "$CHECKSTYLE_VIOLATION_LINES" || "$CHECKSTYLE_ZERO_COUNT" -lt 5 ]]; then
    echo ""
    echo "[FAIL] [CHECK 2/3] Validação de Checkstyle falhou (módulos limpos=$CHECKSTYLE_ZERO_COUNT, esperado >= 5)." >&2
    exit 1
fi

# Validação explícita dos contadores Surefire por módulo (linhas de resumo Results:)
read -r TOTAL_RUN TOTAL_FAIL TOTAL_ERR TOTAL_SKIP < <(
    tr -d '\r' < "$MVN_LOG" | awk '
        /^\[INFO\] Tests run: [0-9]+, Failures: [0-9]+, Errors: [0-9]+, Skipped: [0-9]+$/ {
            gsub(/,/, "", $0)
            run += $4
            fail += $6
            err += $8
            skip += $10
        }
        END {
            printf "%d %d %d %d\n", run, fail, err, skip
        }
    '
)

echo ""
echo "--- Resumo Verificado [CHECK 2/3] ---"
echo "Checkstyle módulos com 0 violações : $CHECKSTYLE_ZERO_COUNT / 5"
echo "Surefire Tests Run                 : $TOTAL_RUN"
echo "Surefire Failures / Errors / Skip  : $TOTAL_FAIL / $TOTAL_ERR / $TOTAL_SKIP"

if [[ "$TOTAL_RUN" -lt 50 || "$TOTAL_FAIL" -ne 0 || "$TOTAL_ERR" -ne 0 || "$TOTAL_SKIP" -ne 0 ]]; then
    echo "[FAIL] [CHECK 2/3] Suíte unitária fora do baseline esperado (>=50 testes, 0 falhas/erros/skips)." >&2
    exit 1
fi

echo "[PASS] [CHECK 2/3] Testes Unitários ($TOTAL_RUN/$TOTAL_RUN) + Checkstyle (0 violações) aprovados."
echo ""

# ==============================================================================
# CHECK 3 — Regressão Determinística AI vs AI (sim -s <seed>)
# ==============================================================================
echo "=============================================================================="
echo " [CHECK 3/3] Regressão Determinística AI vs AI (forge.sh sim)"
echo "=============================================================================="

if [[ ! -x "$RESOLVED_SIM_DIR/forge.sh" ]]; then
    echo "[FAIL] [CHECK 3/3] Executável forge.sh não encontrado em FORGE_SIM_DIR=$RESOLVED_SIM_DIR" >&2
    exit 1
fi
if [[ ! -d "$RESOLVED_PRECONS_DIR" ]]; then
    echo "[FAIL] [CHECK 3/3] Diretório de precons não encontrado: $RESOLVED_PRECONS_DIR" >&2
    exit 1
fi

extract_sim_outcomes() {
    local log_file="$1"
    tr -d '\r' < "$log_file" | awk '
        /^Game Outcome: Turn [0-9]+$/ {
            turn = $3
        }
        /^Game Result: Game [0-9]+ ended in [0-9]+ ms\. .+ has won!$/ {
            game_num = $4
            winner = $0
            sub(/^Game Result: Game [0-9]+ ended in [0-9]+ ms\. /, "", winner)
            sub(/ has won!$/, "", winner)
            printf "Game %s | Turn %s | Winner: %s\n", game_num, turn, winner
            turn = "?"
        }
    '
}

# --- Bateria A: Seed 42 (Baseline Oficial, 3 jogos) ---
echo "--- [Bateria A] Baseline Oficial: Special Forces.dck vs Whirlpool.dck (-n 3 -s 42 -q) ---"
SIM_A_LOG="$TMP_DIR/sim-seed-42.log"
if ! (
    cd "$RESOLVED_SIM_DIR"
    ./forge.sh sim \
        -D "$RESOLVED_PRECONS_DIR" \
        -d "Special Forces.dck" "Whirlpool.dck" \
        -n 3 -s 42 -q
) 2>&1 | tee "$SIM_A_LOG"; then
    echo ""
    echo "[FAIL] [CHECK 3/3] Execução da Bateria A (seed 42) retornou erro." >&2
    exit 1
fi

EXPECTED_A="$(cat <<'EOF'
Game 1 | Turn 7 | Winner: Ai(2)-Whirlpool
Game 2 | Turn 12 | Winner: Ai(1)-Special Forces
Game 3 | Turn 14 | Winner: Ai(1)-Special Forces
EOF
)"
ACTUAL_A="$(extract_sim_outcomes "$SIM_A_LOG")"

echo ""
echo "--- Verificação Determinística [Bateria A — Seed 42] ---"
printf '%s\n' "$ACTUAL_A"
if [[ "$ACTUAL_A" != "$EXPECTED_A" ]]; then
    echo ""
    echo "[FAIL] [CHECK 3/3] Divergência determinística na Bateria A (seed 42)!" >&2
    echo "Esperado:" >&2
    printf '%s\n' "$EXPECTED_A" >&2
    echo "Obtido:" >&2
    printf '%s\n' "$ACTUAL_A" >&2
    exit 1
fi
echo "[OK] Bateria A (seed 42) idêntica ao baseline determinístico."
echo ""

# --- Bateria B: Seed 1337 (Controle Extra, 2 jogos) ---
echo "--- [Bateria B] Controle Extra: Special Forces.dck vs Whirlpool.dck (-n 2 -s 1337 -q) ---"
SIM_B_LOG="$TMP_DIR/sim-seed-1337.log"
if ! (
    cd "$RESOLVED_SIM_DIR"
    ./forge.sh sim \
        -D "$RESOLVED_PRECONS_DIR" \
        -d "Special Forces.dck" "Whirlpool.dck" \
        -n 2 -s 1337 -q
) 2>&1 | tee "$SIM_B_LOG"; then
    echo ""
    echo "[FAIL] [CHECK 3/3] Execução da Bateria B (seed 1337) retornou erro." >&2
    exit 1
fi

EXPECTED_B="$(cat <<'EOF'
Game 1 | Turn 18 | Winner: Ai(2)-Whirlpool
Game 2 | Turn 8 | Winner: Ai(1)-Special Forces
EOF
)"
ACTUAL_B="$(extract_sim_outcomes "$SIM_B_LOG")"

echo ""
echo "--- Verificação Determinística [Bateria B — Seed 1337] ---"
printf '%s\n' "$ACTUAL_B"
if [[ "$ACTUAL_B" != "$EXPECTED_B" ]]; then
    echo ""
    echo "[FAIL] [CHECK 3/3] Divergência determinística na Bateria B (seed 1337)!" >&2
    echo "Esperado:" >&2
    printf '%s\n' "$EXPECTED_B" >&2
    echo "Obtido:" >&2
    printf '%s\n' "$ACTUAL_B" >&2
    exit 1
fi
echo "[OK] Bateria B (seed 1337) idêntica ao baseline determinístico."
echo ""
echo "[PASS] [CHECK 3/3] Regressão Determinística AI vs AI aprovada (5/5 partidas exatas)."
echo ""

echo "=============================================================================="
echo " RESULTADO FINAL: [ALL GATES PASSED]"
echo "  - Check 1 (Regra de Ouro & Escopo Git) : PASS"
echo "  - Check 2 (Unit Tests 50/50 + Checkstyle 0) : PASS"
echo "  - Check 3 (AI Sim Seed 42 [3g] + Seed 1337 [2g]) : PASS"
echo "=============================================================================="
