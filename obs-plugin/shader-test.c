#include <obs-module.h>
#include <stdio.h>
#include <windows.h>
int main(int argc, char **argv) {
 if (argc != 2) return 2;
 SetDllDirectoryW(L"C:\\Program Files\\obs-studio\\bin\\64bit");
 graphics_t *graphics = NULL;
 if (gs_create(&graphics, "C:/Program Files/obs-studio/bin/64bit/libobs-d3d11.dll", 0) != 0) return 3;
 gs_enter_context(graphics);
 char *errors = NULL;
 gs_effect_t *effect = gs_effect_create_from_file(argv[1], &errors);
 printf("shader=%s\n%s\n", effect ? "OK" : "FAILED", errors ? errors : "");
 if (effect) gs_effect_destroy(effect);
 gs_leave_context();
 gs_destroy(graphics);
 return effect ? 0 : 1;
}
