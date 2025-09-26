document.addEventListener('DOMContentLoaded', () => {
    // --- BANCO DE DADOS E ESTADO GLOBAL ---
    let listaDeTreinos = [];
    let indiceTreinoEditando = null;
    let exerciciosTemporarios = [];

    // --- LÓGICA DO CRONÔMETRO ---
    let audioCtx;
    let treinoState = {
        treinoAtual: null,
        exercicioAtualIndex: 0,
        cicloAtual: 1,
        estado: 'parado', // parado, preparacao, exercicio, pausa, finalizado
        tempoRestante: 0,
        duracaoTotalEstado: 0,
        intervalo: null,
        estaPausado: false,
        isFirstPreparation: true,
    };
    
    // --- SELETORES DE ELEMENTOS (DOM) ---
    const telas = { 
        inicial: document.getElementById('tela-inicial'), 
        adicionar: document.getElementById('tela-adicionar'), 
        lista: document.getElementById('tela-lista-treinos'), 
        treino: document.getElementById('tela-treino') 
    };
    const botoes = { 
        irAdicionar: document.getElementById('btn-ir-adicionar'), 
        irLista: document.getElementById('btn-ir-lista'), 
        voltarDaAdicao: document.getElementById('btn-voltar-da-adicao'), 
        voltarDaLista: document.getElementById('btn-voltar-da-lista'), 
        salvarTreino: document.getElementById('btn-salvar-treino'), 
        addExercicioLista: document.getElementById('btn-add-exercicio-lista'),
        iniciarTreino: document.getElementById('btn-iniciar-treino'), 
        pausarRetomar: document.getElementById('btn-pausar-retomar'), 
        cancelarTreino: document.getElementById('btn-cancelar-treino') 
    };
    const formTreino = { 
        titulo: document.getElementById('titulo-form'), 
        btnSalvar: document.getElementById('btn-salvar-treino'), 
        inputs: { 
            nome: document.getElementById('nome-treino'), 
            ciclos: document.getElementById('ciclos-treino'), 
            pausa: document.getElementById('pausa-ciclo') 
        }
    };
    const formExercicio = {
        inputs: {
            nome: document.getElementById('nome-exercicio'),
            tempo: document.getElementById('tempo-exercicio'),
        }
    };
    const containerListaTreinos = document.getElementById('lista-treinos-container');
    const containerListaTemp = document.getElementById('lista-exercicios-temporaria');
    const telaTreinoUI = { 
        status: document.getElementById('status-treino'), 
        nomeExercicio: document.getElementById('nome-exercicio-ativo'), 
        timer: document.getElementById('timer-display'), 
        ciclos: document.getElementById('ciclos-info'), 
        progressCircle: document.getElementById('progress-ring-circle'),
        proximoInfo: document.getElementById('proximo-info'),
    };
    const circumference = telaTreinoUI.progressCircle.r.baseVal.value * 2 * Math.PI;

    // --- FUNÇÕES DE ÁUDIO ---
    function setupAudio() { if (!audioCtx) { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } }
    function tocarBip(freq = 440, duracao = 0.1) {
        if (!audioCtx) return;
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(freq, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.5, audioCtx.currentTime);
        oscillator.start(audioCtx.currentTime);
        oscillator.stop(audioCtx.currentTime + duracao);
    }

    // --- FUNÇÕES DE NAVEGAÇÃO E CRUD ---
    function mostrarTela(nomeTela) { for (const tela of Object.values(telas)) { tela.classList.remove('ativa'); } telas[nomeTela].classList.add('ativa'); }
    
    function limparFormularioTreino() {
        Object.values(formTreino.inputs).forEach(i => i.value = '');
        Object.values(formExercicio.inputs).forEach(i => i.value = '');
        exerciciosTemporarios = [];
        renderizarListaTemporaria();
    }

    function renderizarListaTemporaria() {
        containerListaTemp.innerHTML = '';
        if (exerciciosTemporarios.length === 0) {
            containerListaTemp.innerHTML = `<p class="lista-vazia-mini">Nenhum exercício adicionado.</p>`;
        }
        exerciciosTemporarios.forEach((ex, i) => {
            const item = document.createElement('div');
            item.className = 'item-temp';
            item.innerHTML = `<span>${ex.nome} (${ex.tempo}s)</span><button class="item-temp-remover" data-index="${i}">&times;</button>`;
            containerListaTemp.appendChild(item);
        });
    }

    function adicionarExercicioTemporario() {
        const nome = formExercicio.inputs.nome.value.trim();
        const tempo = parseInt(formExercicio.inputs.tempo.value);
        if (!nome || !(tempo > 0)) { alert('Preencha nome e tempo do exercício.'); return; }
        exerciciosTemporarios.push({ nome, tempo });
        formExercicio.inputs.nome.value = '';
        formExercicio.inputs.tempo.value = '';
        formExercicio.inputs.nome.focus();
        renderizarListaTemporaria();
    }
    
    function removerExercicioTemporario(index) {
        exerciciosTemporarios.splice(index, 1);
        renderizarListaTemporaria();
    }

    function prepararFormularioParaAdicao() {
        limparFormularioTreino();
        indiceTreinoEditando = null;
        formTreino.titulo.textContent = "Novo Treino";
        formTreino.btnSalvar.textContent = "Salvar Treino";
        mostrarTela('adicionar');
    }

    function prepararFormularioParaEdicao(index) {
        const treino = listaDeTreinos[index]; if (!treino) return;
        limparFormularioTreino();
        indiceTreinoEditando = index;
        formTreino.inputs.nome.value = treino.nome;
        formTreino.inputs.ciclos.value = treino.ciclos;
        formTreino.inputs.pausa.value = treino.pausa;
        exerciciosTemporarios = [...treino.exercicios]; // Copia os exercícios para a lista temporária
        renderizarListaTemporaria();
        formTreino.titulo.textContent = "Editar Treino";
        formTreino.btnSalvar.textContent = "Salvar Alterações";
        mostrarTela('adicionar');
    }

    function renderizarListaTreinos() {
        containerListaTreinos.innerHTML = '';
        if (listaDeTreinos.length === 0) { containerListaTreinos.innerHTML = `<p class="lista-vazia">Nenhum treino criado.</p>`; return; }
        listaDeTreinos.forEach((treino, i) => {
            const item = document.createElement('div'); item.classList.add('treino-item'); item.dataset.index = i;
            item.innerHTML = `<div class="treino-info"><h3>${treino.nome}</h3><p>${treino.exercicios.length} exercícios, ${treino.ciclos} ciclos, ${treino.pausa}s pausa</p></div><div class="treino-acoes"><button class="icon-btn editar" title="Editar"><svg viewBox="0 0 24 24"><path d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.13,5.12L18.88,8.87M3,17.25V21H6.75L17.81,9.94L14.06,6.19L3,17.25Z"></path></svg></button><button class="icon-btn apagar" title="Apagar"><svg viewBox="0 0 24 24"><path d="M9,3V4H4V6H5V19A2,2 0 0,0 7,21H17A2,2 0 0,0 19,19V6H20V4H15V3H9M7,6H17V19H7V6M9,8V17H11V8H9M13,8V17H15V8H13Z"></path></svg></button></div>`;
            containerListaTreinos.appendChild(item);
        });
    }

    function salvarTreino() {
        const nome = formTreino.inputs.nome.value.trim();
        const ciclos = parseInt(formTreino.inputs.ciclos.value);
        const pausa = parseInt(formTreino.inputs.pausa.value);

        if (!nome || !(ciclos > 0) || !(pausa >= 0) || exerciciosTemporarios.length === 0) { 
            alert('Preencha todos os campos e adicione pelo menos um exercício.'); 
            return; 
        }

        const novoTreino = { nome, ciclos, pausa, exercicios: [...exerciciosTemporarios] };
        
        if (indiceTreinoEditando !== null) {
            listaDeTreinos[indiceTreinoEditando] = novoTreino;
        } else {
            listaDeTreinos.push(novoTreino);
        }

        limparFormularioTreino();
        indiceTreinoEditando = null;
        renderizarListaTreinos();
        mostrarTela('lista');
    }

    function apagarTreino(index) { listaDeTreinos.splice(index, 1); renderizarListaTreinos(); }

    // --- FUNÇÕES DO CRONÔMETRO ---
    function setProgress(percent) { const offset = circumference - percent / 100 * circumference; telaTreinoUI.progressCircle.style.strokeDashoffset = offset; }
    
    function iniciarTreino() {
        if (listaDeTreinos.length === 0) { alert('Crie um treino antes de iniciar!'); return; }
        setupAudio();
        const treinoParaIniciar = listaDeTreinos[0]; // Inicia sempre o primeiro treino da lista
        treinoState = { 
            treinoAtual: treinoParaIniciar,
            exercicioAtualIndex: 0, 
            cicloAtual: 1, 
            estado: 'preparacao', 
            tempoRestante: 5, 
            duracaoTotalEstado: 5, 
            intervalo: null, 
            estaPausado: false,
            isFirstPreparation: true,
        };
        mostrarTela('treino');
        iniciarContagem();
    }

    function iniciarContagem() {
        if (treinoState.intervalo) clearInterval(treinoState.intervalo);
        tocarBip();
        treinoState.intervalo = setInterval(tick, 1000);
        atualizarUI();
    }

    function tick() {
        if (treinoState.estaPausado) return;
        treinoState.tempoRestante--;
        
        if (treinoState.tempoRestante <= 5 && treinoState.tempoRestante > 0) {
             tocarBip(550, 0.08);
        }

        atualizarUI();
        if (treinoState.tempoRestante <= 0) {
            clearInterval(treinoState.intervalo);
            proximoEstado();
        }
    }

    function proximoEstado() {
        const { treinoAtual } = treinoState;

        switch (treinoState.estado) {
            case 'preparacao':
            case 'exercicio':
                const ultimoExercicioDoCiclo = treinoState.exercicioAtualIndex === treinoAtual.exercicios.length - 1;
                if (ultimoExercicioDoCiclo) {
                    const ultimoCicloDoTreino = treinoState.cicloAtual === treinoAtual.ciclos;
                    if (ultimoCicloDoTreino) {
                        treinoState.estado = 'finalizado';
                    } else {
                        treinoState.estado = 'pausa';
                        treinoState.tempoRestante = treinoAtual.pausa;
                        treinoState.duracaoTotalEstado = treinoAtual.pausa;
                    }
                } else {
                    treinoState.exercicioAtualIndex++;
                    treinoState.estado = 'exercicio'; // Vai direto para o próximo exercício
                    const proximoExercicio = treinoAtual.exercicios[treinoState.exercicioAtualIndex];
                    treinoState.tempoRestante = proximoExercicio.tempo;
                    treinoState.duracaoTotalEstado = proximoExercicio.tempo;
                }
                break;

            case 'pausa':
                treinoState.cicloAtual++;
                treinoState.exercicioAtualIndex = 0;
                treinoState.estado = 'exercicio'; // Vai direto para o primeiro exercício do novo ciclo
                const primeiroExercicio = treinoAtual.exercicios[0];
                treinoState.tempoRestante = primeiroExercicio.tempo;
                treinoState.duracaoTotalEstado = primeiroExercicio.tempo;
                break;
        }

        if (treinoState.estado !== 'finalizado') {
            iniciarContagem();
        } else {
            finalizarTreino();
        }
    }

    function atualizarUI() {
        const { treinoAtual, exercicioAtualIndex, tempoRestante, duracaoTotalEstado, cicloAtual, estado, isFirstPreparation } = treinoState;
        
        // Assegura que temos um treino para processar
        if (!treinoAtual) return;
        
        const exercicio = treinoAtual.exercicios[exercicioAtualIndex];
        
        telaTreinoUI.timer.textContent = tempoRestante;
        setProgress(100 - (tempoRestante / duracaoTotalEstado * 100));

        // Atualiza o texto "A seguir"
        let proximoTexto = "A seguir: ";
        if (estado === 'exercicio') {
            const ultimoExercicio = exercicioAtualIndex === treinoAtual.exercicios.length - 1;
            if (ultimoExercicio) {
                proximoTexto += (cicloAtual === treinoAtual.ciclos) ? "Fim do Treino" : "Pausa";
            } else {
                proximoTexto += treinoAtual.exercicios[exercicioAtualIndex + 1].nome;
            }
        } else if (estado === 'pausa') {
            proximoTexto += treinoAtual.exercicios[0].nome;
        } else {
            proximoTexto = ""; 
        }
        telaTreinoUI.proximoInfo.textContent = proximoTexto;

        // Atualiza o status principal
        switch (estado) {
            case 'preparacao':
                telaTreinoUI.status.textContent = "Prepare-se";
                telaTreinoUI.nomeExercicio.textContent = exercicio.nome;
                telaTreinoUI.progressCircle.style.stroke = 'var(--cor-aviso)';
                break;
            case 'exercicio':
                telaTreinoUI.status.textContent = "Exercício";
                telaTreinoUI.nomeExercicio.textContent = exercicio.nome;
                if (tempoRestante <= 5) {
                    telaTreinoUI.progressCircle.style.stroke = 'var(--cor-perigo)';
                } else if (tempoRestante <= 10) {
                    telaTreinoUI.progressCircle.style.stroke = 'var(--cor-aviso)';
                } else {
                    telaTreinoUI.progressCircle.style.stroke = 'var(--cor-neon)';
                }
                break;
            case 'pausa':
                telaTreinoUI.status.textContent = "Pausa";
                telaTreinoUI.nomeExercicio.textContent = "Descanse...";
                telaTreinoUI.progressCircle.style.stroke = 'var(--cor-pausa)';
                break;
        }
        telaTreinoUI.ciclos.textContent = `Ciclo ${cicloAtual} / ${treinoAtual.ciclos}`;
    }

    function pausarRetomarTreino() {
        treinoState.estaPausado = !treinoState.estaPausado;
        botoes.pausarRetomar.textContent = treinoState.estaPausado ? 'Retomar' : 'Pausar';
        if (!treinoState.estaPausado) tocarBip(523, 0.05);
    }

    function cancelarTreino() {
        clearInterval(treinoState.intervalo);
        treinoState.estado = 'parado';
        mostrarTela('inicial');
    }

    function finalizarTreino() {
        tocarBip(880, 0.3);
        telaTreinoUI.status.textContent = "Parabéns!";
        telaTreinoUI.nomeExercicio.textContent = "Treino Concluído";
        telaTreinoUI.timer.textContent = "FIM";
        telaTreinoUI.ciclos.textContent = "";
        setProgress(100);
        botoes.pausarRetomar.style.display = 'none';
        botoes.cancelarTreino.textContent = 'Voltar';
    }

    // --- EVENT LISTENERS ---
    botoes.irAdicionar.addEventListener('click', prepararFormularioParaAdicao);
    botoes.irLista.addEventListener('click', () => { renderizarListaTreinos(); mostrarTela('lista'); });
    botoes.voltarDaAdicao.addEventListener('click', () => mostrarTela('inicial'));
    botoes.voltarDaLista.addEventListener('click', () => mostrarTela('inicial'));
    botoes.salvarTreino.addEventListener('click', salvarTreino);
    botoes.addExercicioLista.addEventListener('click', adicionarExercicioTemporario);
    botoes.iniciarTreino.addEventListener('click', iniciarTreino);
    botoes.pausarRetomar.addEventListener('click', pausarRetomarTreino);
    
    botoes.cancelarTreino.addEventListener('click', () => {
         if(treinoState.estado === 'finalizado') {
             botoes.pausarRetomar.style.display = 'inline-block';
             botoes.cancelarTreino.textContent = 'Cancelar';
         }
         cancelarTreino();
    });
    
    containerListaTreinos.addEventListener('click', (e) => {
        const item = e.target.closest('.treino-item'); if (!item) return;
        const index = parseInt(item.dataset.index);
        if (e.target.closest('.apagar')) apagarTreino(index);
        else if (e.target.closest('.editar')) prepararFormularioParaEdicao(index);
    });

    containerListaTemp.addEventListener('click', (e) => {
        if (e.target.classList.contains('item-temp-remover')) {
            const index = parseInt(e.target.dataset.index);
            removerExercicioTemporario(index);
        }
    });
    
    // Inicialização
    telaTreinoUI.progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    telaTreinoUI.progressCircle.style.strokeDashoffset = circumference;
});

