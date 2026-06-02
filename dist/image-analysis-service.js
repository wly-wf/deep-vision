import { z } from 'zod';
import { ListToolsRequestSchema, CallToolRequestSchema, } from '@modelcontextprotocol/sdk/types.js';
import { FileService } from './file-service.js';
import { ChatService } from './chat-service.js';
// 定义参数验证模式
const AnalyzeImageParamsSchema = z.object({
    image: z.string().describe('图片URL或本地文件路径'),
    prompt: z
        .string()
        .optional()
        .default('请描述这张图片的内容')
        .describe('对图片的问题或分析要求'),
});
/**
 * 图片分析服务类
 */
export class ImageAnalysisService {
    chatService;
    constructor(agnesApiKey, agnesModel = 'agnes-2.0-flash', qwenApiKey, qwenModel = 'Qwen/Qwen3-VL-30B-A3B-Instruct') {
        this.chatService = new ChatService(agnesApiKey, agnesModel, qwenApiKey, qwenModel);
    }
    /**
     * 分析图片
     */
    async analyzeImage(params) {
        // 验证参数
        const validatedParams = AnalyzeImageParamsSchema.parse(params);
        // 处理图片输入（本地路径 → base64，URL → 原样）
        const imageUrl = await FileService.processImageInput(validatedParams.image);
        // 调用聊天服务进行分析（Agnes 主模型 + Qwen 备用自动切换）
        return await this.chatService.visionCompletions(imageUrl, validatedParams.prompt);
    }
}
/**
 * 注册 analyze_image 工具到 MCP 服务器
 */
export function registerImageAnalysisTool(server, agnesApiKey, agnesModel = 'agnes-2.0-flash', qwenApiKey, qwenModel = 'Qwen/Qwen3-VL-30B-A3B-Instruct') {
    const imageAnalysisService = new ImageAnalysisService(agnesApiKey, agnesModel, qwenApiKey, qwenModel);
    // 处理工具列表请求
    server.setRequestHandler(ListToolsRequestSchema, async () => {
        return {
            tools: [
                {
                    name: 'analyze_image',
                    description: '使用 Agnes-2.0-Flash 视觉模型分析图片内容（自动降级至 Qwen3-VL 备用）。支持本地图片文件和在线图片URL。',
                    inputSchema: {
                        type: 'object',
                        properties: {
                            image: {
                                type: 'string',
                                description: '图片URL或本地文件路径',
                            },
                            prompt: {
                                type: 'string',
                                description: '对图片的问题或分析要求',
                                default: '请描述这张图片的内容',
                            },
                        },
                        required: ['image'],
                    },
                },
            ],
        };
    });
    // 处理工具调用请求
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
        const { name, arguments: args } = request.params;
        if (name === 'analyze_image') {
            try {
                const result = await imageAnalysisService.analyzeImage(args);
                return {
                    content: [
                        {
                            type: 'text',
                            text: result,
                        },
                    ],
                };
            }
            catch (error) {
                const errMsg = error instanceof Error ? error.message : String(error);
                process.stderr.write(`[deep-vision] 分析图片时出错: ${errMsg}\n`);
                return {
                    content: [
                        {
                            type: 'text',
                            text: `分析图片失败: ${errMsg}`,
                        },
                    ],
                    isError: true,
                };
            }
        }
        return {
            content: [
                {
                    type: 'text',
                    text: `未知工具: ${name}`,
                },
            ],
            isError: true,
        };
    });
}
//# sourceMappingURL=image-analysis-service.js.map