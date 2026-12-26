/**
 * StockfishEngine manages communication with the local Stockfish Web Worker
 * via the standard Universal Chess Interface (UCI) protocol.
 */
export class StockfishEngine {
  private worker: Worker | null = null;
  private onBestMoveCallback: ((move: string) => void) | null = null;

  /**
   * Initializes the browser Web Worker pointing to public/stockfish.js.
   * This is done on-demand and kept as a single persistent instance.
   */
  private initWorker() {
    if (this.worker) return;

    try {
      // Load stockfish.js from the public directory (shares the same origin)
      const worker = new Worker("/stockfish.js");
      this.worker = worker;

      // Handle message outputs from the Stockfish engine
      worker.onmessage = (e: MessageEvent) => {
        if (worker !== this.worker) return;
        const line = e.data;
        
        // Stockfish outputs bestmove in the format: "bestmove e2e4 ponder e7e5"
        if (line.startsWith("bestmove")) {
          const parts = line.split(" ");
          const bestMove = parts[1]; // e.g., "e2e4"

          if (this.onBestMoveCallback) {
            this.onBestMoveCallback(bestMove && bestMove !== "(none)" ? bestMove : "");
            this.onBestMoveCallback = null;
          }
        }
      };

      worker.onerror = () => {
        if (worker === this.worker) this.terminate();
      };

      // Initialize the UCI protocol handshake
      this.worker.postMessage("uci");
      this.worker.postMessage("isready");
    } catch (err) {
      this.terminate();
      console.error("Failed to initialize Stockfish worker:", err);
    }
  }

  /**
   * Calculates the best move for a given position FEN.
   * 
   * @param fen The Forsyth-Edwards Notation string representing the current board state
   * @param depth The calculation depth limit (higher is stronger but takes longer)
   * @param skillLevel The Stockfish skill level option (0 to 20)
   * @returns A promise that resolves to the best move string (e.g., "e2e4")
   */
  getBestMove(fen: string, depth: number, skillLevel: number): Promise<string> {
    return new Promise((resolve) => {
      // A superseded search cannot return a move for the new position.
      if (this.onBestMoveCallback) this.terminate();
      if (!this.worker) {
        this.initWorker();
      }

      if (!this.worker) {
        resolve(""); // Fallback in case worker is unavailable
        return;
      }

      // Register the resolve callback to trigger when the engine responds
      this.onBestMoveCallback = resolve;

      // Set engine options: Skill Level sets internal strength
      this.worker.postMessage(`setoption name Skill Level value ${skillLevel}`);
      
      // Load current position FEN into the engine
      this.worker.postMessage(`position fen ${fen}`);
      
      // Instruct engine to start searching up to the specified depth
      this.worker.postMessage(`go depth ${depth}`);
    });
  }

  /**
   * Terminate the worker instance to release CPU resources.
   */
  terminate() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.onBestMoveCallback?.("");
      this.onBestMoveCallback = null;
    }
  }
}
