import { OpenAI } from 'openai';

/**
 * 双模型聊天服务
 * 主模型：Agnes-2.0-Flash（通过 Agnes API）
 * 备用模型：Qwen3-VL（通过 ModelScope API）
 */
export class ChatService {
  private agnesClient: OpenAI;
  private qwenClient: OpenAI | null = null;
  private agnesModel: string;
  private qwenModel: string;

  constructor(
    agnesApiKey: string,
    agnesModel: string = 'agnes-2.0-flash',
    qwenApiKey?: string,
    qwenModel: string = 'Qwen/Qwen3-VL-30B-A3B-Instruct'
  ) {
    // 初始化 Agnes API 客户端
    this.agnesClient = new OpenAI({
      baseURL: 'https://apihub.agnes-ai.com/v1',
      apiKey: agnesApiKey,
    });
    this.agnesModel = agnesModel;

    // 初始化 Qwen/ModelScope API 客户端（作为备用）
    if (qwenApiKey) {
      this.qwenClient = new OpenAI({
        baseURL: 'https://api-inference.modelscope.cn/v1',
        apiKey: qwenApiKey,
      });
    }
    this.qwenModel = qwenModel;
  }

  /**
   * 视觉分析 — 主模型优先，失败自动切换备用模型
   */
  async visionCompletions(
    imageUrl: string,
    prompt: string = '请描述这张图片的内容',
    options: {
      temperature?: number;
      topP?: number;
      maxTokens?: number;
    } = {}
  ): Promise<string> {
    const messages = this.buildMessages(imageUrl, prompt);

    // 1. 首选：Agnes-2.0-Flash
    try {
      const result = await this.callVisionAPI(
        this.agnesClient,
        this.agnesModel,
        messages,
        options,
        'Agnes'
      );
      if (result) return result;
    } catch (error) {
      process.stderr.write(
        `[deep-vision] Agnes 主模型调用失败，准备切换备用模型: ${error instanceof Error ? error.message : String(error)}\n`
      );
    }

    // 2. 备用：Qwen3-VL (ModelScope)
    if (this.qwenClient) {
      try {
        process.stderr.write(`[deep-vision] 切换到备用模型: ${this.qwenModel}\n`);
        const result = await this.callVisionAPI(
          this.qwenClient,
          this.qwenModel,
          messages,
          options,
          'Qwen/ModelScope'
        );
        if (result) return result;
      } catch (error) {
        process.stderr.write(
          `[deep-vision] 备用模型调用也失败: ${error instanceof Error ? error.message : String(error)}\n`
        );
      }
    } else {
      process.stderr.write('[deep-vision] 未配置 MODELSCOPE_TOKEN，无法使用备用模型\n');
    }

    // 3. 全部失败
    throw new Error('所有视觉模型均调用失败，请检查 API Key 和网络连接');
  }

  /**
   * 构建多模态消息
   */
  private buildMessages(imageUrl: string, prompt: string) {
    // 图片内容 — 兼容 OpenAI 格式（Agnes 和 ModelScope 都支持）
    const imageContent = {
      type: 'image_url' as const,
      image_url: {
        url: imageUrl,
        detail: 'auto' as const,
      },
    };

    return [
      {
        role: 'user' as const,
        content: [
          {
            type: 'text' as const,
            text: prompt,
          },
          imageContent,
        ],
      },
    ];
  }

  /**
   * 调用视觉API的通用方法
   */
  private async callVisionAPI(
    client: OpenAI,
    model: string,
    messages: ReturnType<typeof this.buildMessages>,
    options: { temperature?: number; topP?: number; maxTokens?: number },
    label: string
  ): Promise<string> {
    const response = await client.chat.completions.create({
      model,
      messages,
      stream: false,
      temperature: options.temperature ?? 0.7,
      top_p: options.topP ?? 1.0,
      ...(options.maxTokens && { max_tokens: options.maxTokens }),
    });

    const result = response.choices[0]?.message?.content;
    if (!result) {
      throw new Error(`[${label}] API返回内容为空`);
    }

    return result;
  }
}
