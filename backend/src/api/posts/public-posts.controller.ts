
import { Controller, Get } from "@nestjs/common";
import { PostsService } from "./posts.service";

@Controller("posts")
export class PublicPostsController {
  constructor(private readonly postsService: PostsService) {}

  @Get("public")
  findPublished() {
    return this.postsService.findPublished();
  }
}
