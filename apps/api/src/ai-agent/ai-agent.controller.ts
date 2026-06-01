import {
  Controller, Post, Get, Delete, Body, Param, Res, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AiAgentService } from './ai-agent.service';

@ApiTags('ai-agent')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ai')
export class AiAgentController {
  constructor(private readonly ai: AiAgentService) {}

  @Post('chat')
  @ApiOperation({ summary: 'Streaming chat with Fin AI analyst (SSE)' })
  async chat(
    @Body() body: { sessionId?: string; message: string; accountId?: string; symbol?: string },
    @CurrentUser() user: any,
    @Res() res: Response,
  ) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const result = await this.ai.streamChat(
      {
        userId: user.id,
        sessionId: body.sessionId,
        message: body.message,
        accountId: body.accountId,
        symbol: body.symbol,
      },
      (chunk: string) => {
        res.write(`data: ${JSON.stringify({ type: 'text', content: chunk })}\n\n`);
      },
      (toolName: string, args: any) => {
        res.write(`data: ${JSON.stringify({ type: 'tool_call', toolName, toolArgs: args })}\n\n`);
      },
      (toolName: string, r: any) => {
        res.write(`data: ${JSON.stringify({ type: 'tool_result', toolName, toolResult: r })}\n\n`);
      },
    );

    res.write(`data: ${JSON.stringify({ type: 'done', sessionId: result?.sessionId })}\n\n`);
    res.end();
  }

  @Get('sessions')
  @ApiOperation({ summary: 'List AI chat sessions' })
  getSessions(@CurrentUser() user: any) {
    return this.ai.getSessions(user.id);
  }

  @Get('sessions/:id/messages')
  @ApiOperation({ summary: 'Get messages for a chat session' })
  getMessages(@Param('id') id: string, @CurrentUser() user: any) {
    return this.ai.getMessages(id, user.id);
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a chat session' })
  deleteSession(@Param('id') id: string, @CurrentUser() user: any) {
    return this.ai.deleteSession(id, user.id);
  }
}
