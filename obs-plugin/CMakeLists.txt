cmake_minimum_required(VERSION 3.24)
project(liquid-chat-glass VERSION 1.0.0 LANGUAGES C)

if(NOT WIN32 OR NOT CMAKE_SIZEOF_VOID_P EQUAL 8)
  message(FATAL_ERROR "This project targets OBS Studio 32, Windows x64 only.")
endif()

set(LIBOBS_INCLUDE_DIR "" CACHE PATH "Directory containing obs-module.h from OBS 32")
set(LIBOBS_LIBRARY "" CACHE FILEPATH "Full path to OBS 32 x64 obs.lib import library")
set(LIBOBS_EXTRA_INCLUDE_DIRS "" CACHE STRING "Additional SDK/generated/dependency include directories (semicolon-separated)")
if(NOT EXISTS "${LIBOBS_INCLUDE_DIR}/obs-module.h")
  message(FATAL_ERROR "Set LIBOBS_INCLUDE_DIR to the OBS 32 libobs header directory.")
endif()
if(NOT EXISTS "${LIBOBS_LIBRARY}")
  message(FATAL_ERROR "Set LIBOBS_LIBRARY to the OBS 32 x64 import library (obs.lib).")
endif()

add_library(liquid-chat-glass MODULE src/plugin.c)
target_compile_features(liquid-chat-glass PRIVATE c_std_11)
target_include_directories(liquid-chat-glass PRIVATE
  "${LIBOBS_INCLUDE_DIR}" ${LIBOBS_EXTRA_INCLUDE_DIRS})
target_link_libraries(liquid-chat-glass PRIVATE "${LIBOBS_LIBRARY}")
target_compile_definitions(liquid-chat-glass PRIVATE
  WIN32_LEAN_AND_MEAN NOMINMAX _CRT_SECURE_NO_WARNINGS _WIN32_WINNT=0x0601)
set_target_properties(liquid-chat-glass PROPERTIES PREFIX "")
if(MSVC)
  target_compile_options(liquid-chat-glass PRIVATE /W4 /utf-8)
  set_property(TARGET liquid-chat-glass PROPERTY MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>DLL")
endif()

install(TARGETS liquid-chat-glass RUNTIME DESTINATION obs-plugins/64bit
  LIBRARY DESTINATION obs-plugins/64bit)
install(FILES data/liquid-glass.effect DESTINATION data/obs-plugins/liquid-chat-glass)
