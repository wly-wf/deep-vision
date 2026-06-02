#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerImageAnalysisTool } from './image-analysis-service.js';
// ── 环境变量配置 ──────────────────────────────────────────────
const AGNES_API_KEY = process.env.AGNES_API_KEY;
const AGNES_MODEL = process.env.AGNES_MODEL || 'agnes-2.0-flash';
const MODELSCOPE_TOKEN = process.env.MODELSCOPE_TOKEN;
const MODELSCOPE_MODEL = process.env.MODELSCOPE_MODEL || 'Qwen/Qwen3-VL-30B-A3B-Instruct';
// 检查必需的 API Key
if (!AGNES_API_KEY) {
    process.stderr.write('[deep-vision] 错误：未设置 AGNES_API_KEY 环境变量\n');
    process.stderr.write('请在客户端配置中设置环境变量：\n');
    process.stderr.write(JSON.stringify({
        mcpServers: {
            'deep-vision': {
                type: 'stdio',
                command: 'node',
                args: ['path/to/deep-vision/dist/index.js'],
                env: {
                    AGNES_API_KEY: 'your_agnes_api_key_here',
                    AGNES_MODEL: 'agnes-2.0-flash',
                    MODELSCOPE_TOKEN: 'your_modelscope_token_here (可选，作为备用)',
                    MODELSCOPE_MODEL: 'Qwen/Qwen3-VL-30B-A3B-Instruct',
                },
            },
        },
    }, null, 2) + '\n');
    process.exit(1);
}
// 如果未配置备用模型，给出提示（不阻止启动）
if (!MODELSCOPE_TOKEN) {
    process.stderr.write('[deep-vision] 提示：未设置 MODELSCOPE_TOKEN，主模型 Agnes 调用失败时将无法自动切换备用模型\n');
}
/**
 * deep-vision MCP 服务器
 * 主模型：Agnes-2.0-Flash  |  备用模型：Qwen3-VL (ModelScope)
 */
class McpServerApplication {
    server;
    constructor() {
        this.server = new Server({
            name: 'deep-vision',
            version: '1.0.0',
        });
        this.setupErrorHandling();
    }
    /**
     * 注册所有工具
     */
    async registerTools() {
        try {
            registerImageAnalysisTool(this.server, AGNES_API_KEY, AGNES_MODEL, MODELSCOPE_TOKEN, MODELSCOPE_MODEL);
        }
        catch (error) {
            process.stderr.write(`[deep-vision] 工具注册失败: ${error instanceof Error ? error.message : String(error)}\n`);
            throw error;
        }
    }
    /**
     * 全局错误处理 & 优雅关闭
     */
    setupErrorHandling() {
        process.on('uncaughtException', (error) => {
            process.stderr.write(`[deep-vision] 未捕获异常: ${error instanceof Error ? error.message : String(error)}\n`);
            this.gracefulShutdown(1);
        });
        process.on('unhandledRejection', (reason) => {
            process.stderr.write(`[deep-vision] 未处理的Promise拒绝: ${reason instanceof Error ? reason.message : String(reason)}\n`);
            this.gracefulShutdown(1);
        });
        process.on('SIGINT', () => {
            process.stderr.write('[deep-vision] 收到 SIGINT，正在优雅关闭...\n');
            this.gracefulShutdown(0);
        });
        process.on('SIGTERM', () => {
            process.stderr.write('[deep-vision] 收到 SIGTERM，正在优雅关闭...\n');
            this.gracefulShutdown(0);
        });
    }
    gracefulShutdown(exitCode) {
        try {
            process.exit(exitCode);
        }
        catch {
            process.exit(1);
        }
    }
    /**
     * 启动服务器
     */
    async start() {
        try {
            await this.registerTools();
            const transport = new StdioServerTransport();
            await this.server.connect(transport);
        }
        catch (error) {
            process.stderr.write(`[deep-vision] 服务器启动失败: ${error instanceof Error ? error.message : String(error)}\n`);
            throw error;
        }
    }
}
// 入口
async function main() {
    try {
        const app = new McpServerApplication();
        await app.start();
    }
    catch (error) {
        process.stderr.write(`[deep-vision] 应用程序启动失败: ${error instanceof Error ? error.message : String(error)}\n`);
        process.exit(1);
    }
}
main();
//# sourceMappingURL=index.js.map