import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { ChatService } from './chat.service';
import { ChatMessage } from './entities/chat-message.entity';
import { ChatRoom } from './entities/chat-room-entity';
import { User } from '../users/entities/user.entity';
import { ChatRoomMember } from './entities/chat-room-member.entity';

describe('ChatService', () => {
    let service: ChatService;
    let mockQueryRunner;
    let mockDataSource;
    let mockChatRepository;

    const mockCreatedAt = new Date('2026-12-06T20:30:00Z');

    beforeEach(async () => {
        console.log('Entered beforeEach');

        mockQueryRunner = {
            connect: jest.fn(),
            startTransaction: jest.fn(),
            commitTransaction: jest.fn(),
            rollbackTransaction: jest.fn(),
            release: jest.fn(),

            manager: {
                save: jest.fn(async (entity, message) => {
                    return {
                        ...message,
                        created_at: mockCreatedAt
                    };
                }),
                update: jest.fn(),
            }
        };

        mockDataSource = {
            createQueryRunner: jest.fn()
                .mockReturnValue(mockQueryRunner)
        };

        mockChatRepository = {
            create: jest.fn(dto => dto)
        };

        const module: TestingModule =
            await Test.createTestingModule({
                providers: [
                    ChatService,
                    {
                        provide: DataSource,
                        useValue: mockDataSource
                    },
                    {
                        provide: getRepositoryToken(ChatMessage),
                        useValue: mockChatRepository
                    },
                    {
                        provide: getRepositoryToken(User),
                        useValue: {}
                    },
                    {
                        provide: getRepositoryToken(ChatRoomMember),
                        useValue: {}
                    },
                    {
                        provide: getRepositoryToken(ChatRoom),
                        useValue: {}
                    }
                ]
            }).compile();


        service = module.get<ChatService>(ChatService);

    });

    it('메시지 저장 시 채팅방의 마지막 메시지 갱신', async () => {
        
        const room_id = 10;
        const sender_id = 1;
        const content = '안녕';

        const result = await service.saveMessage(
            room_id,
            sender_id,
            content
        );
        
        expect(mockQueryRunner.manager.save)
            .toHaveBeenCalledWith(ChatMessage, {
                room_id,
                sender_id,
                content
            }
        );

        expect(mockQueryRunner.manager.update)
            .toHaveBeenCalledWith(
                ChatRoom,
                room_id,
                {
                    last_message: content,
                    last_message_at: mockCreatedAt
                }
            );

        expect(mockQueryRunner.commitTransaction)
            .toHaveBeenCalledTimes(1);
        
        expect(mockQueryRunner.release)
            .toHaveBeenCalledTimes(1);

        expect(mockQueryRunner.rollbackTransaction)
            .not.toHaveBeenCalled();

        expect(result.content).toBe('CI 실패 검증');
    });

    it('메시지 저장 실패시 트랜잭션 롤백', async () => {
        
        const room_id = 10;
        const sender_id = 1;
        const content = '안녕';

        mockQueryRunner.manager.save
            .mockRejectedValueOnce(new Error('메시지 저장 실패'));

        await expect(
            service.saveMessage(room_id, sender_id, content)
        ).rejects.toThrow('메시지 저장 실패');

        expect(mockQueryRunner.manager.update)
            .not.toHaveBeenCalled();

        expect(mockQueryRunner.commitTransaction)
            .not.toHaveBeenCalled();
        
        expect(mockQueryRunner.rollbackTransaction)
            .toHaveBeenCalledTimes(1);

        expect(mockQueryRunner.release)
        .toHaveBeenCalledTimes(1);
    })

    it('메시지 저장 성공 후 채팅방 갱신 실패시 롤백', async () => {
        
        const room_id = 10;
        const sender_id = 1;
        const content = '안녕';

        mockQueryRunner.manager.update
            .mockRejectedValueOnce(new Error('채팅방 갱신 실패'));

        await expect(service.saveMessage(room_id, sender_id, content)
        ).rejects.toThrow('채팅방 갱신 실패');
        
        expect(mockQueryRunner.manager.save)
            .toHaveBeenCalledWith(ChatMessage, {
                room_id,
                sender_id,
                content
            }
        );

        expect(mockQueryRunner.manager.save)
            .toHaveBeenCalledTimes(1);

        expect(mockQueryRunner.manager.update)
            .toHaveBeenCalledTimes(1);

        expect(mockQueryRunner.commitTransaction)
            .not.toHaveBeenCalled();
        
        expect(mockQueryRunner.rollbackTransaction)
            .toHaveBeenCalledTimes(1);

        expect(mockQueryRunner.release)
            .toHaveBeenCalledTimes(1);
    })
});