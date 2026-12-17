#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <node_api.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#if defined(__linux__)
#include <linux/openat2.h>
#include <sys/syscall.h>
#define ROOT_FLAGS (O_PATH | O_DIRECTORY | O_NOFOLLOW)
#elif defined(__APPLE__) && defined(O_RESOLVE_BENEATH)
#ifdef O_SEARCH
#define ROOT_FLAGS (O_SEARCH | O_DIRECTORY | O_NOFOLLOW)
#else
#define ROOT_FLAGS (O_RDONLY | O_DIRECTORY | O_NOFOLLOW)
#endif
#else
#error Directory confinement is unavailable in this SDK
#endif

static int open_beneath(int root, const char *path) {
  const int flags = O_RDONLY | O_CLOEXEC | O_NONBLOCK;
#if defined(__linux__)
  const struct open_how how = {
    .flags = flags,
    .resolve = RESOLVE_BENEATH | RESOLVE_NO_MAGICLINKS,
  };
  return (int)syscall(SYS_openat2, root, path, &how, sizeof(how));
#else
  return openat(root, path, flags | O_RESOLVE_BENEATH);
#endif
}

static bool confinement_denial(int error) {
#if defined(__linux__)
  return error == EXDEV;
#else
#ifdef ENOTCAPABLE
  if (error == ENOTCAPABLE) return true;
#endif
  return error == EACCES || error == EPERM;
#endif
}

static int probe_host(void) {
  int root = open("/", ROOT_FLAGS | O_CLOEXEC);
  if (root < 0) return -errno;

  int accepted = open_beneath(root, ".");
  int error = errno;
  if (accepted < 0) {
    close(root);
    if (error == ENOSYS || error == EINVAL || error == E2BIG || error == ENOTSUP) return 0;
#if defined(__linux__)
    // A working syscall reports EBADF for this control. EPERM indicates syscall filtering.
    if (error == EPERM && open_beneath(-1, ".") < 0 && errno == EPERM) return 0;
#endif
    return -error;
  }
  close(accepted);

  // Some older kernels may ignore an unfamiliar open flag. Verify refusal as well.
  int refused = open_beneath(root, "/");
  error = errno;
  close(root);
  if (refused < 0) return confinement_denial(error) ? 1 : -error;
  close(refused);
  return 0;
}

typedef struct {
  napi_async_work work;
  napi_deferred deferred;
  int32_t root;
  int result;
  char path[];
} open_request;

static void execute_open(napi_env env, void *data) {
  (void)env;
  open_request *request = data;
  int fd = open_beneath(request->root, request->path);
  int error = errno;
  if (fd < 0 && (confinement_denial(error) || error == EAGAIN)) error = EACCES;
  request->result = fd >= 0 ? fd : -error;
}

static void complete_open(napi_env env, napi_status status, void *data) {
  open_request *request = data;
  napi_value result;
  if (status == napi_ok && napi_create_int32(env, request->result, &result) == napi_ok &&
      napi_resolve_deferred(env, request->deferred, result) == napi_ok) {
    napi_delete_async_work(env, request->work);
    free(request);
    return;
  }

  if (request->result >= 0) close(request->result);
  napi_value message;
  if (napi_create_string_utf8(env, "Confined open did not complete", NAPI_AUTO_LENGTH, &message) == napi_ok &&
      napi_create_error(env, NULL, message, &result) == napi_ok) {
    napi_reject_deferred(env, request->deferred, result);
  }
  napi_delete_async_work(env, request->work);
  free(request);
}

static napi_value queue_open(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value argv[2];
  int32_t root;
  size_t length;
  if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc != 2 ||
      napi_get_value_int32(env, argv[0], &root) != napi_ok || root < 0 ||
      napi_get_value_string_utf8(env, argv[1], NULL, 0, &length) != napi_ok || length == 0) {
    napi_throw_type_error(env, NULL, "Expected a directory descriptor and a relative path");
    return NULL;
  }
  open_request *request = calloc(1, sizeof(*request) + length + 1);
  if (!request) {
    napi_throw_error(env, NULL, "Could not allocate a confined open request");
    return NULL;
  }
  request->root = root;
  request->result = -1;
  if (napi_get_value_string_utf8(env, argv[1], request->path, length + 1, NULL) != napi_ok ||
      request->path[0] == '/' || memchr(request->path, '\0', length)) {
    free(request);
    napi_throw_type_error(env, NULL, "Expected a relative path without NUL bytes");
    return NULL;
  }

  napi_value promise, name;
  if (napi_create_promise(env, &request->deferred, &promise) != napi_ok ||
      napi_create_string_utf8(env, "directory confined open", NAPI_AUTO_LENGTH, &name) != napi_ok ||
      napi_create_async_work(env, NULL, name, execute_open, complete_open, request, &request->work) != napi_ok ||
      napi_queue_async_work(env, request->work) != napi_ok) {
    if (request->work) napi_delete_async_work(env, request->work);
    free(request);
    napi_throw_error(env, NULL, "Could not schedule a confined open");
    return NULL;
  }
  return promise;
}

static napi_value probe(napi_env env, napi_callback_info info) {
  (void)info;
  napi_value result;
  if (napi_create_int32(env, probe_host(), &result) != napi_ok) return NULL;
  return result;
}

NAPI_MODULE_INIT() {
  napi_value flags;
  napi_property_descriptor methods[] = {
    { .utf8name = "probe", .method = probe, .attributes = napi_default },
    { .utf8name = "open", .method = queue_open, .attributes = napi_default },
  };
  if (napi_create_int32(env, ROOT_FLAGS, &flags) != napi_ok ||
      napi_set_named_property(env, exports, "rootFlags", flags) != napi_ok ||
      napi_define_properties(env, exports, sizeof(methods) / sizeof(methods[0]), methods) != napi_ok) {
    return NULL;
  }
  return exports;
}
